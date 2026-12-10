import { TicketCustomerNotice } from '../../../../src/ticket/domain/enums/ticket-customer-notice.enum';
import { KeepEmailQuote } from '../../../../src/ticket/domain/services/email-quote-keep';
import { MockEmailQuoteRepository } from '../../../mocks/mock-email-quote.repository';
import { EnsureTicketPortalAccess } from '../../../../src/ticket/domain/services/ticket-portal-access-ensure';
import { MockTicketPortalAccessRepository } from '../../../mocks/mock-ticket-portal-access.repository';
import { RouteInboundEmail } from '../../../../src/email-inbound/domain/services/route-inbound-email';
import { ParsedInboundEmail } from '../../../../src/email-inbound/infrastructure/imap/imap-email-parser';
import { CreateUser } from '../../../../src/user/domain/services/user-create';
import { AddWorkspaceMember } from '../../../../src/workspace/domain/services/workspace-add-member';
import { CreateTicket } from '../../../../src/ticket/domain/services/ticket-create';
import { CreateComment } from '../../../../src/comment/domain/services/comment-create';
import { TicketStatus } from '../../../../src/ticket/domain/enums/ticket-status.enum';
import { TicketPriority } from '../../../../src/ticket/domain/enums/ticket-priority.enum';

import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { User } from '../../../../src/user/domain/entities/user';
import { Mailbox } from '../../../../src/mailbox/domain/entities/mailbox';
import { Workspace } from '../../../../src/workspace/domain/entities/workspace';
import { WorkspaceMember } from '../../../../src/workspace/domain/entities/workspace-member';
import { Ticket } from '../../../../src/ticket/domain/entities/ticket';
import { EventPublisher } from '../../../../src/shared/domain/event-publisher';
import { MailboxRepository } from '../../../../src/mailbox/domain/repositories/mailbox.repository';
import { MailboxType } from '../../../../src/mailbox/domain/enums/mailbox-type.enum';
import { MockUserRepository } from '../../../mocks/mock-user.repository';
import { MockWorkspaceMemberRepository } from '../../../mocks/mock-workspace-member.repository';
import { MockWorkspaceRepository } from '../../../mocks/mock-workspace.repository';
import { MockTicketRepository } from '../../../mocks/mock-ticket.repository';
import { fakeTicketStatusCatalog } from '../../../mocks/mock-workspace-ticket-status.repository';
import { MockCommentRepository } from '../../../mocks/mock-comment.repository';
import { FakeIdGenerator } from '../../../mocks/fake-id-generator';
import { FakePasswordHasher } from '../../../mocks/fake-password-hasher';

class MockMailboxRepository implements MailboxRepository {
  private mailboxes: Mailbox[] = [];

  async create(mailbox: Mailbox): Promise<void> { this.mailboxes.push(mailbox); }
  async findById(id: string): Promise<Mailbox | null> { return this.mailboxes.find((m) => m.getId() === id) ?? null; }
  async findByAddress(address: string): Promise<Mailbox | null> { return this.mailboxes.find((m) => m.address === address) ?? null; }
  async findByWorkspaceId(workspaceId: string): Promise<Mailbox | null> { return this.mailboxes.find((m) => m.workspaceId === workspaceId) ?? null; }
  async findAllByWorkspaceId(workspaceId: string): Promise<Mailbox[]> { return this.mailboxes.filter((m) => m.workspaceId === workspaceId); }
  async findAllByType(type: MailboxType): Promise<Mailbox[]> { return this.mailboxes.filter((m) => m.type === type); }
  async update(mailbox: Mailbox): Promise<void> { const i = this.mailboxes.findIndex((m) => m.getId() === mailbox.getId()); if (i >= 0) this.mailboxes[i] = mailbox; }
  async updateSyncState(): Promise<void> {}
  async updateSendState(): Promise<void> {}
  async updateSentCopyState(): Promise<void> {}
  async delete(id: string): Promise<void> { this.mailboxes = this.mailboxes.filter((m) => m.getId() !== id); }

  seed(mailbox: Mailbox): void { this.mailboxes.push(mailbox); }
}

class FakeEventPublisher implements EventPublisher {
  events: { event: string; data: unknown }[] = [];
  emit(event: string, data: unknown): void { this.events.push({ event, data }); }
}

function baseParsedEmail(overrides: Partial<ParsedInboundEmail> = {}): ParsedInboundEmail {
  return {
    fromAddress: 'sender@external.com',
    toAddresses: ['support@company.com'],
    subject: 'Need help',
    body: 'I have a problem',
    thread: { ticketIds: [], commentIds: [] },
    attachments: [],
    ...overrides,
  };
}

describe('RouteInboundEmail', () => {
  let quotes: MockEmailQuoteRepository;
  let service: RouteInboundEmail;
  let mailboxRepository: MockMailboxRepository;
  let userRepository: MockUserRepository;
  let memberRepository: MockWorkspaceMemberRepository;
  let workspaceRepository: MockWorkspaceRepository;
  let ticketRepository: MockTicketRepository;
  let commentRepository: MockCommentRepository;
  let eventPublisher: FakeEventPublisher;
  let idGenerator: FakeIdGenerator;

  beforeEach(() => {
    mailboxRepository = new MockMailboxRepository();
    userRepository = new MockUserRepository();
    memberRepository = new MockWorkspaceMemberRepository();
    workspaceRepository = new MockWorkspaceRepository();
    ticketRepository = new MockTicketRepository();
    commentRepository = new MockCommentRepository();
    eventPublisher = new FakeEventPublisher();
    idGenerator = new FakeIdGenerator();

    const passwordHasher = new FakePasswordHasher();
    const createUser = new CreateUser(idGenerator, userRepository, passwordHasher);
    const addMember = new AddWorkspaceMember(idGenerator, memberRepository);
    const createTicket = new CreateTicket(idGenerator, ticketRepository, new EnsureTicketPortalAccess(idGenerator, new MockTicketPortalAccessRepository()), fakeTicketStatusCatalog());
    const createComment = new CreateComment(idGenerator, commentRepository);
    quotes = new MockEmailQuoteRepository();

    service = new RouteInboundEmail(
      mailboxRepository,
      userRepository,
      memberRepository,
      workspaceRepository,
      ticketRepository,
      createUser,
      addMember,
      createTicket,
      createComment,
      eventPublisher,
      undefined, undefined, undefined, undefined, undefined, undefined, undefined,
      new KeepEmailQuote(idGenerator, quotes),
    );

    // Seed a mailbox and workspace
    mailboxRepository.seed(new Mailbox({
      id: 'mb-1',
      address: 'support@company.com',
      workspaceId: 'ws-1',
      isActive: true,
    }));

    workspaceRepository.seed(new Workspace({
      id: 'ws-1',
      name: 'Main',
      slug: 'main',
      description: 'Main workspace',
    }));
  });

  it('should create a new ticket from a new email', async () => {
    const result = await service.execute(baseParsedEmail());

    expect(result.action).toBe('ticket-created');
    expect(result.ticketId).toBeDefined();

    const tickets = ticketRepository.getAll();
    expect(tickets).toHaveLength(1);
    expect(tickets[0].name).toBe('Need help');
  });

  it('should add a comment to existing ticket when In-Reply-To matches', async () => {
    // Seed an existing user and ticket
    const existingUser = new User({
      id: 'u-existing',
      email: 'sender@external.com',
      password: 'hashed:pass',
      firstName: 'Sender',
      lastName: 'User',
      isActive: true,
      isSystemAdmin: false,
      isEmailVerified: true,
      language: 'en',
      theme: 'system',
    });
    userRepository.seed(existingUser);
    memberRepository.seed(new WorkspaceMember({
      id: 'wm-1',
      workspaceId: 'ws-1',
      userId: 'u-existing',
      role: WorkspaceRole.USER,
    }));

    const existingTicket = new Ticket({
      id: 'ticket-abc',
      name: 'Original ticket',
      description: 'desc',
      priority: TicketPriority.MEDIUM,
      status: TicketStatus.OPEN,
      statusId: 'status-seeded',
      categoryId: 'cat-issue',
      workspaceId: 'ws-1',
      reporterId: 'u-existing',
      assigneeId: null,
      resolvedAt: null,
      resolvedById: null,
      createdAt: new Date(),
      deletedAt: null,
      tagIds: [],
      customFields: {},
      discardReason: null,
    });
    ticketRepository.create(existingTicket);

    const result = await service.execute(baseParsedEmail({
      thread: { ticketIds: ['ticket-abc'], commentIds: [] },
      body: 'Thanks for looking into this',
    }));

    expect(result.action).toBe('comment-added');
    expect(result.ticketId).toBe('ticket-abc');

    const comments = commentRepository.getAll();
    expect(comments).toHaveLength(1);
    expect(comments[0].ticketId).toBe('ticket-abc');
  });

  it('keeps what the sender wrote as the comment and folds the quote under it', async () => {
    const created = await service.execute(baseParsedEmail());
    const reply = await service.execute(baseParsedEmail({
      thread: { ticketIds: [created.ticketId!], commentIds: [] },
      body: 'Ya funciona, gracias.\n\nOn Tue, 14 Oct 2026 at 12:35, Support <support@company.com> wrote:\n> We restarted the printer.',
    }));

    expect(reply.action).toBe('comment-added');
    const [comment] = commentRepository.getAll();
    expect(comment.content).toContain('Ya funciona, gracias.');
    expect(comment.content).not.toContain('restarted');
    const quote = await quotes.findByTicketAndComment(created.ticketId!, comment.getId());
    expect(quote).toMatchObject({ method: 'text' });
    expect(quote!.content).toContain('We restarted the printer.');
  });

  it('takes the email that opens a ticket whole, a forward included, and folds only its signature', async () => {
    const result = await service.execute(baseParsedEmail({
      body: 'Mira abajo.\n\n---------- Forwarded message ---------\nFrom: Proveedor <p@prov.com>\nDate: Tue, 14 Oct 2026\nSubject: Factura\nTo: cliente@external.com\n\nLa factura vence mañana.\n-- \nAna Pérez',
    }));

    const [ticket] = ticketRepository.getAll();
    expect(ticket.description).toContain('La factura vence mañana.');
    expect(ticket.description).not.toContain('Ana Pérez');
    const quote = await quotes.findByTicketAndComment(result.ticketId!, null);
    expect(quote!.content).toContain('Ana Pérez');
  });

  it('should auto-create a user when email is from unknown address', async () => {
    const result = await service.execute(baseParsedEmail({
      fromAddress: 'newperson@external.com',
    }));

    expect(result.action).toBe('ticket-created');

    const users = await userRepository.findAll();
    const created = users.find((u) => u.email === 'newperson@external.com');
    expect(created).toBeDefined();
    expect(created!.autoCreated).toBe(true);
    expect(created!.firstName).toBe('newperson');
  });

  it('gives a new sender the workspace\'s language once an admin picked it, English otherwise', async () => {
    await service.execute(baseParsedEmail({ fromAddress: 'before@external.com' }));
    const workspace = (await workspaceRepository.findById('ws-1'))!;
    workspace.defaultLanguage = 'en-GB';
    workspace.defaultLanguageChosen = true;
    await workspaceRepository.update(workspace);
    await service.execute(baseParsedEmail({ fromAddress: 'after@external.com' }));

    const users = await userRepository.findAll();
    expect(users.find((u) => u.email === 'before@external.com')!.language).toBe('en');
    expect(users.find((u) => u.email === 'after@external.com')!.language).toBe('en-GB');
  });

  it('should reject email sent to unknown mailbox address', async () => {
    const result = await service.execute(baseParsedEmail({
      toAddresses: ['unknown@other.com'],
    }));

    expect(result.action).toBe('rejected');
    expect(result.reason).toBe('unknown-mailbox');
  });

  it('should add sender as USER member to workspace if not already a member', async () => {
    await service.execute(baseParsedEmail({ fromAddress: 'newguy@ext.com' }));

    const members = await memberRepository.findByWorkspaceId('ws-1');
    const newMember = members.find((m) => {
      // Find the user first to get ID
      return m.role === WorkspaceRole.USER;
    });
    expect(newMember).toBeDefined();
    expect(newMember!.role).toBe(WorkspaceRole.USER);
  });

  it('should emit ticket.created event when creating a new ticket', async () => {
    await service.execute(baseParsedEmail());

    const ticketEvents = eventPublisher.events.filter((e) => e.event === 'ticket.created');
    expect(ticketEvents).toHaveLength(1);
  });

  it('keeps the email\'s files before announcing the new ticket, so its notices can carry them', async () => {
    const eventsWhenFileKept: number[] = [];
    (service as any).createAttachment = { execute: async () => { eventsWhenFileKept.push(eventPublisher.events.filter((e) => e.event === 'ticket.created').length); } };
    await service.execute({
      ...baseParsedEmail(),
      attachments: [{ filename: 'shot.png', mimeType: 'image/png', size: 3, content: Buffer.from('png') }],
    } as any);

    expect(eventsWhenFileKept).toEqual([0]);
    expect(eventPublisher.events.filter((e) => e.event === 'ticket.created')).toHaveLength(1);
  });

  it('should emit comment.created event when adding a comment to existing ticket', async () => {
    userRepository.seed(new User({
      id: 'u-existing',
      email: 'sender@external.com',
      password: 'hashed:pass',
      firstName: 'Sender',
      lastName: 'User',
      isActive: true,
      isSystemAdmin: false,
      isEmailVerified: true,
      language: 'en',
      theme: 'system',
    }));
    memberRepository.seed(new WorkspaceMember({
      id: 'wm-1',
      workspaceId: 'ws-1',
      userId: 'u-existing',
      role: WorkspaceRole.USER,
    }));
    ticketRepository.create(new Ticket({
      id: 'ticket-abc',
      name: 'Original',
      description: 'desc',
      priority: TicketPriority.MEDIUM,
      status: TicketStatus.OPEN,
      statusId: 'status-seeded',
      categoryId: 'cat-issue',
      workspaceId: 'ws-1',
      reporterId: 'u-existing',
      assigneeId: null,
      resolvedAt: null,
      resolvedById: null,
      createdAt: new Date(),
      deletedAt: null,
      tagIds: [],
      customFields: {},
      discardReason: null,
    }));

    await service.execute(baseParsedEmail({ thread: { ticketIds: ['ticket-abc'], commentIds: [] } }));

    const commentEvents = eventPublisher.events.filter((e) => e.event === 'comment.created');
    expect(commentEvents).toHaveLength(1);
  });
});

describe('RouteInboundEmail with email rules', () => {
  it('runs every matching rule on a new ticket and says which ones it applied', async () => {
    const { EvaluateEmailRules } = await import('../../../../src/email-rule/domain/services/email-rule-evaluate');
    const { EmailRule } = await import('../../../../src/email-rule/domain/entities/email-rule');
    const idGenerator = new FakeIdGenerator();
    const mailboxes = new MockMailboxRepository();
    const workspaces = new MockWorkspaceRepository();
    const tickets = new MockTicketRepository();
    const members = new MockWorkspaceMemberRepository();
    mailboxes.seed(new Mailbox({ id: 'mb-1', address: 'support@company.com', workspaceId: 'ws-1', isActive: true }));
    workspaces.seed(new Workspace({ id: 'ws-1', name: 'Main', slug: 'main', description: '' }));
    const rule = (id: string, position: number, values: string[], actions: { type: any; value?: string }[]) => new EmailRule({
      id, workspaceId: 'ws-1', name: id, position, isActive: true, stopProcessing: false, mailboxIds: [],
      conditions: [{ allOf: [{ anyOf: [{ field: 'from' as any, operator: 'contains' as any, values }] }] }], actions,
    });
    const rules = [
      rule('Automated', 0, ['noreply@'], [{ type: 'add-tags', value: 'tag-auto' }, { type: 'set-priority', value: 'low' }]),
      rule('Contoso', 1, ['contoso.example'], [{ type: 'set-priority', value: 'high' }]),
      rule('Other', 2, ['nobody.example'], [{ type: 'set-priority', value: 'critical' }]),
    ];
    const service = new RouteInboundEmail(
      mailboxes, new MockUserRepository(), members, workspaces, tickets,
      new CreateUser(idGenerator, new MockUserRepository(), new FakePasswordHasher()),
      new AddWorkspaceMember(idGenerator, members),
      new CreateTicket(idGenerator, tickets, new EnsureTicketPortalAccess(idGenerator, new MockTicketPortalAccessRepository()), fakeTicketStatusCatalog()),
      new CreateComment(idGenerator, new MockCommentRepository()),
      new FakeEventPublisher(),
      undefined,
      new EvaluateEmailRules({ findByWorkspaceId: async () => rules } as any),
    );

    const result = await service.execute(baseParsedEmail({ fromAddress: 'noreply@contoso.example' }));

    expect(result.appliedRules).toEqual([{ id: 'Automated', name: 'Automated' }, { id: 'Contoso', name: 'Contoso' }]);
    const [ticket] = tickets.getAll();
    expect(ticket.priority).toBe(TicketPriority.HIGH);
    expect(ticket.tagIds).toEqual(['tag-auto']);
  });

  it('applies the new actions: a work status with nobody assigned waits in the queue, the ticket goes quiet, the team is told', async () => {
    const { EvaluateEmailRules } = await import('../../../../src/email-rule/domain/services/email-rule-evaluate');
    const { EmailRule } = await import('../../../../src/email-rule/domain/entities/email-rule');
    const { ApplyEmailRuleEffects } = await import('../../../../src/email-inbound/domain/services/email-rule-effects-apply');
    const { MockDepartmentMemberRepository } = await import('../../../mocks/mock-department.repository');
    const { MockProjectRepository } = await import('../../../mocks/mock-project.repository');
    const { MockTicketParticipantRepository } = await import('../../../mocks/mock-ticket-participant.repository');
    const { WorkspaceRole } = await import('../../../../src/workspace/domain/enums/workspace-role.enum');
    const idGenerator = new FakeIdGenerator();
    const mailboxes = new MockMailboxRepository();
    const workspaces = new MockWorkspaceRepository();
    const tickets = new MockTicketRepository();
    const members = new MockWorkspaceMemberRepository();
    mailboxes.seed(new Mailbox({ id: 'mb-1', address: 'support@company.com', workspaceId: 'ws-1', isActive: true }));
    workspaces.seed(new Workspace({ id: 'ws-1', name: 'Main', slug: 'main', description: '' }));
    members.seed(new WorkspaceMember({ id: 'wm-agent', workspaceId: 'ws-1', userId: 'agent-1', role: WorkspaceRole.AGENT }));
    const catalog = fakeTicketStatusCatalog();
    const inProgress = await catalog.defaultFor('ws-1', TicketStatus.IN_PROGRESS);
    const rules = [new EmailRule({
      id: 'abuse', workspaceId: 'ws-1', name: 'Abuse', position: 0, isActive: true, stopProcessing: false, mailboxIds: [],
      conditions: [{ allOf: [{ anyOf: [{ field: 'subject' as any, operator: 'contains' as any, values: ['abuse'] }] }] }],
      actions: [{ type: 'set-status' as any, value: inProgress.getId() }, { type: 'do-not-email' as any, value: 'ticket' }, { type: 'notify' as any, value: 'user:agent-1' }],
    })];
    const notices: any[] = [];
    const service = new RouteInboundEmail(
      mailboxes, new MockUserRepository(), members, workspaces, tickets,
      new CreateUser(idGenerator, new MockUserRepository(), new FakePasswordHasher()),
      new AddWorkspaceMember(idGenerator, members),
      new CreateTicket(idGenerator, tickets, new EnsureTicketPortalAccess(idGenerator, new MockTicketPortalAccessRepository()), catalog),
      new CreateComment(idGenerator, new MockCommentRepository()),
      new FakeEventPublisher(),
      undefined,
      new EvaluateEmailRules({ findByWorkspaceId: async () => rules } as any),
      undefined, undefined, undefined, undefined, undefined, undefined, undefined,
      new ApplyEmailRuleEffects(idGenerator, members, new MockDepartmentMemberRepository(), { findByWorkspaceId: async () => [] } as any, new MockProjectRepository(), new MockTicketParticipantRepository(), { send: async (p) => { notices.push(p); return { inApp: [], email: [], matrix: [] }; } }),
    );

    const result = await service.execute(baseParsedEmail({ fromAddress: 'reporter@isp.example', subject: 'Abuse report' }));

    const [ticket] = tickets.getAll();
    expect(ticket.status).toBe(TicketStatus.OPEN);
    expect(ticket.customerNotices).toEqual({ muted: 'all', setBy: { by: 'rule', label: 'Abuse', id: 'abuse', at: expect.any(String) } });
    expect(notices.map((n) => n.kind)).toEqual(['email-rule-notice', 'email-rule-unassigned']);
    expect(result.ruleEffects).toMatchObject({ notified: ['agent-1'], emailsStopped: { name: 'Abuse', scope: 'ticket' }, unassignedWork: { statusId: inProgress.getId() } });
  });

  it('puts a rule\'s organization on the ticket only: the sender joins an organization only by its email domain', async () => {
    const { EvaluateEmailRules } = await import('../../../../src/email-rule/domain/services/email-rule-evaluate');
    const { EmailRule } = await import('../../../../src/email-rule/domain/entities/email-rule');
    const { Organization } = await import('../../../../src/organization/domain/entities/organization');
    const { MockOrganizationRepository } = await import('../../../mocks/mock-organization.repository');
    const idGenerator = new FakeIdGenerator();
    const mailboxes = new MockMailboxRepository();
    const workspaces = new MockWorkspaceRepository();
    const tickets = new MockTicketRepository();
    const members = new MockWorkspaceMemberRepository();
    const users = new MockUserRepository();
    mailboxes.seed(new Mailbox({ id: 'mb-1', address: 'support@company.com', workspaceId: 'ws-1', isActive: true }));
    workspaces.seed(new Workspace({ id: 'ws-1', name: 'Main', slug: 'main', description: '' }));
    const organizations = new MockOrganizationRepository();
    await organizations.create(new Organization({ id: 'org-imsm', name: 'IMSM Ltd', description: null, notes: null, logo: null, domains: ['imsm.com'], reference: null, workspaceId: 'ws-1' }));
    const rules = [new EmailRule({
      id: 'pbx', workspaceId: 'ws-1', name: '3CX', position: 0, isActive: true, stopProcessing: false, mailboxIds: [],
      conditions: [{ allOf: [{ anyOf: [{ field: 'subject' as any, operator: 'contains' as any, values: ['voip-imsm'] }] }] }],
      actions: [{ type: 'set-organization' as any, value: 'org-imsm' }],
    })];
    const service = new RouteInboundEmail(
      mailboxes, users, members, workspaces, tickets,
      new CreateUser(idGenerator, users, new FakePasswordHasher()),
      new AddWorkspaceMember(idGenerator, members),
      new CreateTicket(idGenerator, tickets, new EnsureTicketPortalAccess(idGenerator, new MockTicketPortalAccessRepository()), fakeTicketStatusCatalog()),
      new CreateComment(idGenerator, new MockCommentRepository()),
      new FakeEventPublisher(),
      undefined,
      new EvaluateEmailRules({ findByWorkspaceId: async () => rules } as any),
      organizations,
    );
    const organizationOf = async (email: string) => {
      const user = await users.findByEmail(email);
      return (await members.findByWorkspaceAndUser('ws-1', user!.getId()))?.organizationId ?? null;
    };

    // A shared sender: the ticket is IMSM's, the sender stays out of it
    await service.execute(baseParsedEmail({ fromAddress: 'no-reply@itsupport.example', subject: '3CX Notification: voip-imsm' }));
    expect(tickets.getAll()[0].organizationId).toBe('org-imsm');
    expect(await organizationOf('no-reply@itsupport.example')).toBeNull();

    // Someone of the organization's domain joins it
    await service.execute(baseParsedEmail({ fromAddress: 'ana@imsm.com', subject: 'Printer' }));
    expect(tickets.getAll()[1].organizationId).toBe('org-imsm');
    expect(await organizationOf('ana@imsm.com')).toBe('org-imsm');
  });

  it('adds a rule\'s automatic message to the new ticket, with no author, and tells the customer side of it', async () => {
    const { EvaluateEmailRules } = await import('../../../../src/email-rule/domain/services/email-rule-evaluate');
    const { EmailRule } = await import('../../../../src/email-rule/domain/entities/email-rule');
    const idGenerator = new FakeIdGenerator();
    const mailboxes = new MockMailboxRepository();
    const workspaces = new MockWorkspaceRepository();
    const tickets = new MockTicketRepository();
    const members = new MockWorkspaceMemberRepository();
    const comments = new MockCommentRepository();
    mailboxes.seed(new Mailbox({ id: 'mb-1', address: 'support@company.com', workspaceId: 'ws-1', isActive: true }));
    workspaces.seed(new Workspace({ id: 'ws-1', name: 'Main', slug: 'main', description: '' }));
    const rules = [new EmailRule({
      id: 'pbx', workspaceId: 'ws-1', name: '3CX notices', position: 0, isActive: true, stopProcessing: false, mailboxIds: [],
      conditions: [{ allOf: [{ anyOf: [{ field: 'subject' as any, operator: 'contains' as any, values: ['3CX'] }] }] }],
      actions: [{ type: 'add-comment' as any, value: 'No action required.\nThanks!' }],
    })];
    const events = new FakeEventPublisher();
    const service = new RouteInboundEmail(
      mailboxes, new MockUserRepository(), members, workspaces, tickets,
      new CreateUser(idGenerator, new MockUserRepository(), new FakePasswordHasher()),
      new AddWorkspaceMember(idGenerator, members),
      new CreateTicket(idGenerator, tickets, new EnsureTicketPortalAccess(idGenerator, new MockTicketPortalAccessRepository()), fakeTicketStatusCatalog()),
      new CreateComment(idGenerator, comments),
      events,
      undefined,
      new EvaluateEmailRules({ findByWorkspaceId: async () => rules } as any),
    );

    await service.execute(baseParsedEmail({ fromAddress: 'pbx@voip.example', subject: '3CX Notification: Backup Complete' }));
    const ticket = tickets.getAll()[0];
    const [comment] = (await comments.findByTicketId(ticket.getId(), 1, 10)).items;
    expect(comment.authorId).toBeNull();
    expect(comment.automatedBy).toEqual({ ruleId: 'pbx', ruleName: '3CX notices' });
    expect(comment.content).toBe('<p>No action required.<br />Thanks!</p>');
    // After the ticket's own notice, as the workspace's reply
    const names = events.events.map((e) => e.event);
    expect(names.indexOf('comment.automated')).toBeGreaterThan(names.indexOf('ticket.created'));
    expect(events.events.find((e) => e.event === 'comment.automated')?.data).toMatchObject({ commentId: comment.getId(), ruleName: '3CX notices' });
    expect(names).not.toContain('comment.created');
  });

  it('keeps the team quiet about a ticket a rule resolves on arrival, unless the rule says to tell it', async () => {
    const { EvaluateEmailRules } = await import('../../../../src/email-rule/domain/services/email-rule-evaluate');
    const { EmailRule } = await import('../../../../src/email-rule/domain/entities/email-rule');
    const run = async (notifyTeam: boolean) => {
      const idGenerator = new FakeIdGenerator();
      const mailboxes = new MockMailboxRepository();
      const workspaces = new MockWorkspaceRepository();
      const tickets = new MockTicketRepository();
      const members = new MockWorkspaceMemberRepository();
      mailboxes.seed(new Mailbox({ id: 'mb-1', address: 'support@company.com', workspaceId: 'ws-1', isActive: true }));
      workspaces.seed(new Workspace({ id: 'ws-1', name: 'Main', slug: 'main', description: '' }));
      const catalog = fakeTicketStatusCatalog();
      const resolved = await catalog.defaultFor('ws-1', TicketStatus.RESOLVED);
      const rules = [new EmailRule({
        id: 'backup', workspaceId: 'ws-1', name: 'Backups', position: 0, isActive: true, stopProcessing: false, mailboxIds: [],
        conditions: [{ allOf: [{ anyOf: [{ field: 'subject' as any, operator: 'contains' as any, values: ['Backup Complete'] }] }] }],
        actions: [{ type: 'set-status' as any, value: resolved.getId(), ...(notifyTeam && { notifyTeam: true }) }],
      })];
      const events = new FakeEventPublisher();
      const service = new RouteInboundEmail(
        mailboxes, new MockUserRepository(), members, workspaces, tickets,
        new CreateUser(idGenerator, new MockUserRepository(), new FakePasswordHasher()),
        new AddWorkspaceMember(idGenerator, members),
        new CreateTicket(idGenerator, tickets, new EnsureTicketPortalAccess(idGenerator, new MockTicketPortalAccessRepository()), catalog),
        new CreateComment(idGenerator, new MockCommentRepository()),
        events,
        undefined,
        new EvaluateEmailRules({ findByWorkspaceId: async () => rules } as any),
      );
      await service.execute(baseParsedEmail({ fromAddress: 'pbx@voip.example', subject: '3CX Notification: Backup Complete' }));
      expect(tickets.getAll()[0].status).toBe(TicketStatus.RESOLVED);
      return events.events.find((e) => e.event === 'ticket.created')?.data as { quietForTeam?: boolean };
    };

    expect((await run(false)).quietForTeam).toBe(true);
    expect((await run(true)).quietForTeam).toBeUndefined();
  });
});

describe('RouteInboundEmail: what the customer receives is copied from the mailbox when the ticket is created', () => {
  const build = () => {
    const mailboxes = new MockMailboxRepository();
    const tickets = new MockTicketRepository();
    const members = new MockWorkspaceMemberRepository();
    const workspaces = new MockWorkspaceRepository();
    const ids = new FakeIdGenerator();
    const users = new MockUserRepository();
    const service = new RouteInboundEmail(
      mailboxes, users, members, workspaces, tickets,
      new CreateUser(ids, users, new FakePasswordHasher()),
      new AddWorkspaceMember(ids, members),
      new CreateTicket(ids, tickets, new EnsureTicketPortalAccess(ids, new MockTicketPortalAccessRepository()), fakeTicketStatusCatalog()),
      new CreateComment(ids, new MockCommentRepository()),
      new FakeEventPublisher(),
    );
    const mailbox = new Mailbox({ id: 'mb-abuse', address: 'abuse@company.com', workspaceId: 'ws-1', isActive: true, customerNotices: { muted: 'all' } });
    mailboxes.seed(mailbox);
    workspaces.seed(new Workspace({ id: 'ws-1', name: 'Main', slug: 'main', description: '' }));
    return { service, tickets, mailbox };
  };
  const email = (subject: string, fromAddress: string) => baseParsedEmail({ toAddresses: ['abuse@company.com'], subject, fromAddress, mailboxId: 'mb-abuse' });

  it('keeps an existing ticket silent after the mailbox changes, and a new ticket takes the new choice', async () => {
    const { service, tickets, mailbox } = build();
    const first = await service.execute(email('Spam run', 'robot@isp.example'));
    const born = (await tickets.findById(first.ticketId!))!;
    expect(born.customerNotices).toEqual({ muted: 'all', setBy: { by: 'mailbox', label: 'abuse@company.com', id: 'mb-abuse', at: expect.any(String) } });

    mailbox.customerNotices = { muted: [] };

    expect((await tickets.findById(first.ticketId!))!.customerNotices.muted).toBe('all');
    const second = await service.execute(email('Real report', 'person@isp.example'));
    expect((await tickets.findById(second.ticketId!))!.customerNotices).toEqual({ muted: [] });
  });

  it('copies a list of muted kinds', async () => {
    const { service, tickets, mailbox } = build();
    mailbox.customerNotices = { muted: [TicketCustomerNotice.RECEIVED] };
    const result = await service.execute(email('Hello', 'person@isp.example'));
    expect((await tickets.findById(result.ticketId!))!.customerNotices).toMatchObject({ muted: ['received'], setBy: { by: 'mailbox' } });
  });
});
