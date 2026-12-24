import { EVERY_FEATURE } from '../../../helpers/workspace-features';
import { agentAssignees } from '../../../../src/ticket/domain/ticket-assignees';
import { MockTicketParticipantRepository } from '../../../mocks/mock-ticket-participant.repository';
import { FindRepliedTicket } from '../../../../src/email-inbound/domain/services/inbound-email-find-ticket';
import { Comment } from '../../../../src/comment/domain/entities/comment';
import { newTicketNoticeOff } from '../../../../src/ticket/domain/team-notices';
import { stopsEveryEmail } from '../../../../src/ticket/domain/customer-notices';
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
      assignees: agentAssignees(null),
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
      assignees: agentAssignees(null),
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

describe('RouteInboundEmail: answering by email the notice of an internal note', () => {
  const user = (id: string, email: string) => new User({ id, email, password: 'x', firstName: id, lastName: 'Test', isActive: true, isSystemAdmin: false, isEmailVerified: true, language: 'en', theme: 'system' });

  async function world() {
    const users = new MockUserRepository();
    const members = new MockWorkspaceMemberRepository();
    const workspaces = new MockWorkspaceRepository();
    const tickets = new MockTicketRepository();
    const comments = new MockCommentRepository();
    const mailboxes = new MockMailboxRepository();
    const events = new FakeEventPublisher();
    const recordReply = { execute: jest.fn() };
    const ids = new FakeIdGenerator();
    mailboxes.seed(new Mailbox({ id: 'mb-1', address: 'support@company.com', workspaceId: 'ws-1', isActive: true }));
    workspaces.seed(new Workspace({ id: 'ws-1', name: 'Main', slug: 'main', description: '' }));
    users.seed(user('agent', 'agent@company.com'));
    users.seed(user('carla', 'carla@external.com'));
    members.seed(new WorkspaceMember({ id: 'm-agent', workspaceId: 'ws-1', userId: 'agent', role: WorkspaceRole.AGENT }));
    members.seed(new WorkspaceMember({ id: 'm-carla', workspaceId: 'ws-1', userId: 'carla', role: WorkspaceRole.USER }));
    await tickets.create(new Ticket({
      id: 'ticket-1', name: 'Printer', description: 'desc', priority: TicketPriority.MEDIUM, status: TicketStatus.OPEN, statusId: 'status-seeded',
      categoryId: 'cat-issue', workspaceId: 'ws-1', reporterId: 'carla', assignees: agentAssignees('agent'), resolvedAt: null, resolvedById: null,
      createdAt: new Date(), deletedAt: null, tagIds: [], customFields: {}, discardReason: null,
    }));
    (await tickets.findById('ticket-1'))!.reference = 'TK-000001';
    await comments.create(new Comment({ id: 'note-1', content: 'Vault key: 1234', ticketId: 'ticket-1', authorId: 'agent', internal: true }));
    await comments.create(new Comment({ id: 'reply-1', content: 'We are on it', ticketId: 'ticket-1', authorId: 'agent' }));
    const service = new RouteInboundEmail(
      mailboxes, users, members, workspaces, tickets,
      new CreateUser(ids, users, new FakePasswordHasher()), new AddWorkspaceMember(ids, members),
      new CreateTicket(ids, tickets, new EnsureTicketPortalAccess(ids, new MockTicketPortalAccessRepository()), fakeTicketStatusCatalog()),
      new CreateComment(ids, comments), events,
      undefined, undefined, undefined, undefined, undefined,
      new FindRepliedTicket(tickets, comments, new MockTicketParticipantRepository()),
      undefined, undefined, recordReply as never,
    );
    const reply = (from: string, commentIds: string[]) => service.execute(baseParsedEmail({
      fromAddress: from, subject: 'Re: Printer', body: 'Will do', thread: { ticketIds: ['ticket-1'], commentIds },
    }));
    const added = () => comments.getAll().filter((c) => c.content.includes('Will do'));
    // No thread headers at all: only the reference in the subject finds the ticket
    const send = (from: string, subject: string) => service.execute(baseParsedEmail({ fromAddress: from, subject, body: 'Will do', thread: { ticketIds: [], commentIds: [] } }));
    return { reply, send, added, events, recordReply };
  }

  it('stays a note when an agent answers the notice of a note: no email to the customer, no answer counted', async () => {
    const { reply, added, events, recordReply } = await world();
    const result = await reply('agent@company.com', ['note-1']);

    expect(result).toMatchObject({ action: 'comment-added', internal: true });
    expect(added().map((c) => c.internal)).toEqual([true]);
    expect(events.events.find((e) => e.event === 'comment.created')?.data).toMatchObject({ internal: true });
    expect(recordReply.execute).not.toHaveBeenCalled();
  });

  it('stays a note when the agent\'s mail client dropped the thread but the subject keeps the note\'s tag', async () => {
    const { send, added, recordReply } = await world();
    await send('agent@company.com', 'Re: [Main] [Internal note] Re: Printer — TK-000001');
    expect(added().map((c) => c.internal)).toEqual([true]);
    expect(recordReply.execute).not.toHaveBeenCalled();
    // The same subject without the tag is the agent's reply
    const plain = await world();
    await plain.send('agent@company.com', 'Re: [Main] Re: Printer — TK-000001');
    expect(plain.added().map((c) => c.internal)).toEqual([false]);
  });

  it('is a reply when the agent answers a reply, and when a customer writes, whatever ids their email carries', async () => {
    const asReply = await world();
    await asReply.reply('agent@company.com', ['reply-1']);
    expect(asReply.added().map((c) => c.internal)).toEqual([false]);
    expect(asReply.recordReply.execute).toHaveBeenCalledTimes(1);

    const customer = await world();
    await customer.reply('carla@external.com', ['note-1']);
    expect(customer.added().map((c) => c.internal)).toEqual([false]);
  });
});

describe('RouteInboundEmail: an email an agent forwards', () => {
  const user = (id: string, email: string) => new User({ id, email, password: 'x', firstName: id, lastName: 'Test', isActive: true, isSystemAdmin: false, isEmailVerified: true, language: 'en', theme: 'system' });
  const gmailForward = [
    'She is a VIP, call her first.',
    '',
    '---------- Forwarded message ---------',
    'From: Carla Pérez <carla@customer.example>',
    'Date: Tue, 14 Oct 2026 at 12:35',
    'Subject: Printer broken',
    'To: Ana <ana@company.com>',
    '',
    'It prints blank pages.',
  ].join('\n');

  async function world() {
    const users = new MockUserRepository();
    const members = new MockWorkspaceMemberRepository();
    const workspaces = new MockWorkspaceRepository();
    const tickets = new MockTicketRepository();
    const comments = new MockCommentRepository();
    const mailboxes = new MockMailboxRepository();
    const ids = new FakeIdGenerator();
    const rulesSaw: string[] = [];
    mailboxes.seed(new Mailbox({ id: 'mb-1', address: 'support@company.com', workspaceId: 'ws-1', isActive: true }));
    workspaces.seed(new Workspace({ id: 'ws-1', name: 'Main', slug: 'main', description: '' }));
    users.seed(user('ana', 'ana@company.com'));
    users.seed(user('dave', 'dave@client.example'));
    members.seed(new WorkspaceMember({ id: 'm-ana', workspaceId: 'ws-1', userId: 'ana', role: WorkspaceRole.AGENT }));
    members.seed(new WorkspaceMember({ id: 'm-dave', workspaceId: 'ws-1', userId: 'dave', role: WorkspaceRole.USER }));
    const service = new RouteInboundEmail(
      mailboxes, users, members, workspaces, tickets,
      new CreateUser(ids, users, new FakePasswordHasher()), new AddWorkspaceMember(ids, members),
      new CreateTicket(ids, tickets, new EnsureTicketPortalAccess(ids, new MockTicketPortalAccessRepository()), fakeTicketStatusCatalog()),
      new CreateComment(ids, comments), new FakeEventPublisher(),
      undefined,
      { execute: async (email: { fromAddress: string; subject: string }) => { rulesSaw.push(`${email.fromAddress} | ${email.subject}`); return { action: 'proceed', appliedRules: [] }; } } as never,
    );
    return { service, users, tickets, comments, rulesSaw };
  }

  it('opens the forwarded email as its sender\'s ticket, filed by and assigned to the agent, their note kept for agents only', async () => {
    const { service, users, tickets, comments, rulesSaw } = await world();
    const result = await service.execute(baseParsedEmail({ fromAddress: 'ana@company.com', subject: 'Fwd: Printer broken', body: gmailForward, senderAuthenticated: true }));

    const carla = await users.findByEmail('carla@customer.example');
    expect(carla).toBeTruthy();
    const [ticket] = tickets.getAll();
    expect(ticket).toMatchObject({ name: 'Printer broken', reporterId: carla!.getId(), registeredById: 'ana', assignees: [{ type: 'agent', id: 'ana' }] });
    expect(ticket.description).toContain('It prints blank pages.');
    expect(ticket.description).not.toContain('VIP');
    expect(ticket.originDate?.getUTCDate()).toBe(14);
    expect(comments.getAll().map((c) => [c.authorId, c.internal, c.content.includes('VIP')])).toEqual([['ana', true, true]]);
    expect(result).toMatchObject({ action: 'ticket-created', authorId: carla!.getId(), forwardedBy: { id: 'ana', reporterEmail: 'carla@customer.example' } });
    // The rules judge the email that was forwarded, not the forward
    expect(rulesSaw).toEqual(['carla@customer.example | Printer broken']);
  });

  it('stays as always when a customer forwards, or when the original sender cannot be read', async () => {
    const byCustomer = await world();
    await byCustomer.service.execute(baseParsedEmail({ fromAddress: 'dave@client.example', subject: 'Fwd: Printer broken', body: gmailForward, senderAuthenticated: true }));
    expect(byCustomer.tickets.getAll()[0]).toMatchObject({ name: 'Fwd: Printer broken', reporterId: 'dave', registeredById: null });
    expect(byCustomer.comments.getAll()).toHaveLength(0);

    const unreadable = await world();
    await unreadable.service.execute(baseParsedEmail({ fromAddress: 'ana@company.com', subject: 'Fwd: look at this', body: 'Just look', senderAuthenticated: true }));
    expect(unreadable.tickets.getAll()[0]).toMatchObject({ name: 'Fwd: look at this', reporterId: 'ana', registeredById: null });
  });

  it('is an ordinary email when the receiving server does not vouch for the agent: anyone can write their address', async () => {
    const spoofed = await world();
    await spoofed.service.execute(baseParsedEmail({ fromAddress: 'ana@company.com', subject: 'Fwd: Printer broken', body: gmailForward, senderAuthenticated: false }));
    expect(spoofed.tickets.getAll()[0]).toMatchObject({ name: 'Fwd: Printer broken', reporterId: 'ana', registeredById: null });
    expect(spoofed.comments.getAll()).toHaveLength(0);
    expect(await spoofed.users.findByEmail('carla@customer.example')).toBeNull();
  });

  it('is not taken as a forward when it carries the helpdesk\'s own email, or one of a ticket that exists', async () => {
    const own = await world();
    await own.service.execute(baseParsedEmail({ fromAddress: 'ana@company.com', subject: 'Fwd: Your ticket', senderAuthenticated: true,
      body: '---------- Forwarded message ---------\nFrom: Support <support@company.com>\nSubject: Your ticket\n\nWe got it.' }));
    expect(own.tickets.getAll()[0]).toMatchObject({ reporterId: 'ana', registeredById: null });
    expect(await own.users.findByEmail('support@company.com')).toBeNull();

    const existing = await world();
    const open = await existing.service.execute(baseParsedEmail({ fromAddress: 'dave@client.example', subject: 'VPN down' }));
    const opened = existing.tickets.getAll().find((t) => t.getId() === open.ticketId)!;
    opened.reference = 'TK-000042';
    const reference = opened.reference;
    await existing.service.execute(baseParsedEmail({ fromAddress: 'ana@company.com', subject: `Fwd: Re: VPN down ${reference}`, senderAuthenticated: true,
      body: `---------- Forwarded message ---------\nFrom: Dave <dave@client.example>\nSubject: Re: VPN down ${reference}\n\nStill down.` }));
    expect(existing.tickets.getAll().filter((t) => t.registeredById)).toHaveLength(0);
  });

  it('leaves out the forward\'s inline images (a signature\'s logo), keeping its files', async () => {
    const { service, tickets } = await world();
    const files: { filename: string; inline?: boolean }[] = [];
    (service as unknown as { uploadAttachments: (p: { attachments: typeof files }) => Promise<void> }).uploadAttachments = async (p) => { files.push(...p.attachments); };
    await service.execute(baseParsedEmail({ fromAddress: 'ana@company.com', subject: 'Fwd: Printer broken', body: gmailForward, senderAuthenticated: true,
      attachments: [
        { filename: 'logo.png', mimeType: 'image/png', size: 1, content: Buffer.from('x'), inline: true },
        { filename: 'error.jpg', mimeType: 'image/jpeg', size: 1, content: Buffer.from('y') },
      ] }));
    expect(tickets.getAll()).toHaveLength(1);
    expect(files.map((f) => f.filename)).toEqual(['error.jpg']);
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

    expect(result.appliedRules?.map((r) => ({ id: r.id, name: r.name }))).toEqual([{ id: 'Automated', name: 'Automated' }, { id: 'Contoso', name: 'Contoso' }]);
    expect(result.rulesChecked).toBe(3);
    const [ticket] = tickets.getAll();
    expect(ticket.priority).toBe(TicketPriority.HIGH);
    expect(ticket.tagIds).toEqual(['tag-auto']);
  });

  it('applies the new actions: a work status with nobody assigned waits in the queue, the ticket goes quiet, the team is told', async () => {
    const { EvaluateEmailRules } = await import('../../../../src/email-rule/domain/services/email-rule-evaluate');
    const { EmailRule } = await import('../../../../src/email-rule/domain/entities/email-rule');
    const { ApplyEmailRuleEffects } = await import('../../../../src/email-inbound/domain/services/email-rule-effects-apply');
    const { MockDepartmentMemberRepository, departmentAgentsOf } = await import('../../../mocks/mock-department.repository');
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
    const events = new FakeEventPublisher();
    const notices: any[] = [];
    const service = new RouteInboundEmail(
      mailboxes, new MockUserRepository(), members, workspaces, tickets,
      new CreateUser(idGenerator, new MockUserRepository(), new FakePasswordHasher()),
      new AddWorkspaceMember(idGenerator, members),
      new CreateTicket(idGenerator, tickets, new EnsureTicketPortalAccess(idGenerator, new MockTicketPortalAccessRepository()), catalog),
      new CreateComment(idGenerator, new MockCommentRepository()),
      events,
      undefined,
      new EvaluateEmailRules({ findByWorkspaceId: async () => rules } as any),
      undefined, undefined, undefined, undefined, undefined, undefined, undefined,
      new ApplyEmailRuleEffects(idGenerator, members, departmentAgentsOf(new MockDepartmentMemberRepository()), { findByWorkspaceId: async () => [] } as any, new MockProjectRepository(), new MockTicketParticipantRepository(), { send: async (p) => { notices.push(p); return { inApp: p.userIds ?? [], email: [], matrix: [] }; } }, EVERY_FEATURE),
    );

    const result = await service.execute(baseParsedEmail({ fromAddress: 'reporter@isp.example', subject: 'Abuse report', oldMail: true }));

    const [ticket] = tickets.getAll();
    expect(ticket.status).toBe(TicketStatus.OPEN);
    expect(ticket.customerNotices).toEqual({ muted: 'all', setBy: { by: 'rule', label: 'Abuse', id: 'abuse', at: expect.any(String) } });
    expect(notices.map((n) => n.kind)).toEqual(['email-rule-notice', 'email-rule-unassigned']);
    // The ticket's own notices know who the rule told, and how; its activity keeps only whom
    expect(events.events.find((e) => e.event === 'ticket.created')?.data).toMatchObject({ toldByRule: { inApp: ['agent-1'], email: [], matrix: [] }, oldMail: true });
    expect(result.ruleEffects).not.toHaveProperty('noticeSent');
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
      const [ticket] = tickets.getAll();
      expect(ticket.status).toBe(TicketStatus.RESOLVED);
      expect(events.events.some((e) => e.event === 'ticket.created')).toBe(true);
      return ticket.teamNotices;
    };

    expect(await run(false)).toMatchObject({ muted: ['created'], mutedChannels: [], setBy: { by: 'rule', label: 'Backups', id: 'backup' } });
    expect(await run(true)).toEqual({ muted: [], mutedChannels: [] });
  });

  it('keeps the team quiet about a ticket still open when a rule\'s notifications leave it out, and says which rule', async () => {
    const { EvaluateEmailRules } = await import('../../../../src/email-rule/domain/services/email-rule-evaluate');
    const { EmailRule } = await import('../../../../src/email-rule/domain/entities/email-rule');
    const { ApplyEmailRuleEffects } = await import('../../../../src/email-inbound/domain/services/email-rule-effects-apply');
    const { MockDepartmentMemberRepository, departmentAgentsOf } = await import('../../../mocks/mock-department.repository');
    const { MockProjectRepository } = await import('../../../mocks/mock-project.repository');
    const { MockTicketParticipantRepository } = await import('../../../mocks/mock-ticket-participant.repository');
    const run = async (notifications: string | Record<string, unknown>) => {
      const idGenerator = new FakeIdGenerator();
      const mailboxes = new MockMailboxRepository();
      const workspaces = new MockWorkspaceRepository();
      const tickets = new MockTicketRepository();
      const members = new MockWorkspaceMemberRepository();
      mailboxes.seed(new Mailbox({ id: 'mb-1', address: 'support@company.com', workspaceId: 'ws-1', isActive: true }));
      workspaces.seed(new Workspace({ id: 'ws-1', name: 'Main', slug: 'main', description: '' }));
      const rules = [new EmailRule({
        id: 'pbx', workspaceId: 'ws-1', name: '3CX notices', position: 0, isActive: true, stopProcessing: false, mailboxIds: [],
        conditions: [{ allOf: [{ anyOf: [{ field: 'subject' as any, operator: 'contains' as any, values: ['3CX'] }] }] }],
        actions: [{ type: 'notifications' as any, ...(typeof notifications === 'string' ? { value: notifications } : notifications) }],
      })];
      const events = new FakeEventPublisher();
      const service = new RouteInboundEmail(
        mailboxes, new MockUserRepository(), members, workspaces, tickets,
        new CreateUser(idGenerator, new MockUserRepository(), new FakePasswordHasher()),
        new AddWorkspaceMember(idGenerator, members),
        new CreateTicket(idGenerator, tickets, new EnsureTicketPortalAccess(idGenerator, new MockTicketPortalAccessRepository()), fakeTicketStatusCatalog()),
        new CreateComment(idGenerator, new MockCommentRepository()),
        events,
        undefined,
        new EvaluateEmailRules({ findByWorkspaceId: async () => rules } as any),
        undefined, undefined, undefined, undefined, undefined, undefined, undefined,
        new ApplyEmailRuleEffects(idGenerator, members, departmentAgentsOf(new MockDepartmentMemberRepository()), { findByWorkspaceId: async () => [] } as any, new MockProjectRepository(), new MockTicketParticipantRepository(), { send: async () => ({ inApp: [], email: [], matrix: [] }) }, EVERY_FEATURE),
      );
      const result = await service.execute(baseParsedEmail({ fromAddress: 'pbx@voip.example', subject: '3CX Notification: Update available' }));
      const [ticket] = tickets.getAll();
      expect(ticket.status).toBe(TicketStatus.OPEN);
      expect(events.events.some((e) => e.event === 'ticket.created')).toBe(true);
      return { quiet: newTicketNoticeOff(ticket.teamNotices), customerMuted: stopsEveryEmail(ticket.customerNotices), ticket, effects: result.ruleEffects };
    };

    const customerOnly = await run('customer-only');
    expect(customerOnly).toMatchObject({ quiet: true, customerMuted: false });
    // As the first version did: only the "new ticket" notice, and the customer's emails, never what they see in the app
    expect(customerOnly.ticket.teamNotices).toMatchObject({ muted: ['created'], mutedChannels: [], setBy: { by: 'rule', label: '3CX notices', id: 'pbx' } });
    expect(customerOnly.effects).toEqual({ teamSilenced: { id: 'pbx', name: '3CX notices', muted: ['created'], mutedChannels: [] } });
    expect((await run('team-only')).ticket.customerNotices).toMatchObject({ muted: [], mutedChannels: ['email'], setBy: { by: 'rule', id: 'pbx' } });
    expect(await run('none')).toMatchObject({ quiet: true, customerMuted: true });
    expect(await run('team-only')).toMatchObject({ quiet: false, customerMuted: true });
    expect(await run('everyone')).toMatchObject({ quiet: false, customerMuted: false });

    // Machine alerts: only the rooms hear of it, and never of a reply; the sender gets no confirmation, only replies
    const alerts = await run({ customerMuted: ['received'], customerChannels: [], teamMuted: ['customer-reply'], teamChannels: ['inApp', 'email', 'matrix'] });
    expect(alerts.ticket.teamNotices).toMatchObject({ muted: ['customer-reply'], mutedChannels: ['inApp', 'email', 'matrix'], setBy: { by: 'rule', id: 'pbx' } });
    expect(alerts.ticket.customerNotices).toMatchObject({ muted: ['received'], mutedChannels: [], setBy: { by: 'rule', id: 'pbx' } });
    expect(alerts.effects).toEqual({
      customerMuted: { id: 'pbx', name: '3CX notices', muted: ['received'] },
      teamSilenced: { id: 'pbx', name: '3CX notices', muted: ['customer-reply'], mutedChannels: ['inApp', 'email', 'matrix'] },
    });

    // Nobody on the customer side is told of anything, in the app either
    const nobody = await run({ customerMuted: 'all', teamMuted: [] });
    expect(nobody.ticket.customerNotices).toMatchObject({ muted: 'all', mutedChannels: [] });
    expect(nobody.effects).toEqual({ emailsStopped: { id: 'pbx', name: '3CX notices', scope: 'ticket' } });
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
