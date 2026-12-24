import { Workspace } from '../../../src/workspace/domain/entities/workspace';
import { TicketCreatedHandler } from '../../../src/email/handlers/ticket-created.handler';
import { StatusChangedHandler } from '../../../src/email/handlers/status-changed.handler';
import { TicketReopenedHandler } from '../../../src/email/handlers/ticket-reopened.handler';
import { StatusChangedEvent, TicketCreatedEvent, TicketReopenedEvent } from '../../../src/email/domain/events';
import { TicketCustomerNotice as Notice } from '../../../src/ticket/domain/enums/ticket-customer-notice.enum';
import { CustomerNotices } from '../../../src/ticket/domain/customer-notices';
import { TicketStatus } from '../../../src/ticket/domain/enums/ticket-status.enum';
import { NotificationType } from '../../../src/notification/domain/enums/notification-type.enum';
import { User } from '../../../src/user/domain/entities/user';
import { WorkspaceMember } from '../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../src/workspace/domain/enums/workspace-role.enum';
import { MockWorkspaceMemberRepository } from '../../mocks/mock-workspace-member.repository';
import { MockTicketRepository } from '../../mocks/mock-ticket.repository';
import { MockUserRepository } from '../../mocks/mock-user.repository';
import { MockNotificationPreferenceRepository } from '../../mocks/mock-notification-preference.repository';
import { MockAuditLogRepository } from '../../mocks/mock-audit-log.repository';
import { MockMailboxRepository } from '../../mocks/mock-mailbox.repository';
import { MockTicketParticipantRepository } from '../../mocks/mock-ticket-participant.repository';
import { MockTicketPortalAccessRepository } from '../../mocks/mock-ticket-portal-access.repository';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';
import { FakeEventPublisher } from '../../mocks/fake-event-publisher';
import { makeTicket } from '../ticket/application/ticket-security-fixtures';
import { WorkspaceLinks } from '../../../src/shared/domain/workspace-links';

/**
 * Each handler asks the one gate (EmailOptOuts) about its own kind of customer email: muting that
 * kind leaves the customer out (and is recorded), muting any other kind lets the email go.
 */
const WS = 'ws';
const SET_BY = { by: 'mailbox' as const, label: 'abuse@acme.example', id: 'mb-abuse', at: '2026-11-28T10:15:00.000Z' };

const user = (id: string) => new User({
  id, email: `${id}@example.com`, password: 'x', firstName: id, lastName: '', isActive: true, isSystemAdmin: false,
  isEmailVerified: true, language: 'en', theme: 'system', emailsDisabled: false,
});

async function world(notices: CustomerNotices, status: TicketStatus = TicketStatus.IN_PROGRESS) {
  const members = new MockWorkspaceMemberRepository();
  members.seed(new WorkspaceMember({ id: 'm-contact', workspaceId: WS, userId: 'contact', role: WorkspaceRole.USER }));
  members.seed(new WorkspaceMember({ id: 'm-agent', workspaceId: WS, userId: 'agent', role: WorkspaceRole.AGENT }));
  const users = new MockUserRepository();
  users.seed(user('contact'));
  users.seed(user('agent'));
  const tickets = new MockTicketRepository();
  const ticket = makeTicket({ id: 't-1', workspaceId: WS, reporterId: 'contact', assigneeId: 'agent', status });
  ticket.customerNotices = notices;
  await tickets.create(ticket);
  const sent: { to: string[] }[] = [];
  const emailService = { send: async (p: { to: string[] }) => { sent.push(p); return { success: true }; } };
  const audit = new MockAuditLogRepository();
  const deps = {
    emailService: emailService as any,
    users: users as any,
    notifications: { create: async () => undefined } as any,
    preferences: new MockNotificationPreferenceRepository() as any,
    ids: new FakeIdGenerator() as any,
    mailboxes: new MockMailboxRepository() as any,
    tickets: tickets as any,
    participants: new MockTicketParticipantRepository() as any,
    senders: { findByWorkspaceId: async () => null } as any,
    audit: audit as any,
    members: members as any,
    frontend: { resolve: async () => 'https://app.example', links: async (_id: string, slug: string) => new WorkspaceLinks('https://app.example', slug, false) } as any,
    categories: { findById: async () => null } as any,
    // A live workspace: a suspended one (not found) sends nothing
    workspaces: { findById: async (id: string) => new Workspace({ id, name: 'Acme', slug: 'acme', description: '' }) } as any,
    portal: new MockTicketPortalAccessRepository() as any,
    events: new FakeEventPublisher() as any,
    statuses: { findById: async () => null } as any,
  };
  return { deps, sent, audit };
}

type Deps = Awaited<ReturnType<typeof world>>['deps'];

const mutedEntries = (audit: MockAuditLogRepository) => audit.entries.filter((e) => (e.metadata as Record<string, unknown>)?.reason === 'customer-notice-muted');
const toContact = (sent: { to: string[] }[]) => sent.filter((s) => s.to.includes('contact@example.com'));

describe('The confirmation ("we received your request") asks for the received kind', () => {
  const event: TicketCreatedEvent = {
    ticketId: 't-1', ticketName: 'Printer', priority: 'medium', categoryId: '', reporterId: 'contact', reporterName: 'Contact',
    workspaceId: WS, workspaceName: 'Acme', workspaceSlug: 'acme', portalToken: 'portal-token', source: 'portal',
  };
  const handler = (d: Deps) => new TicketCreatedHandler(
    d.emailService, d.users, d.notifications, d.preferences, d.ids, d.mailboxes, d.tickets, d.participants, d.senders, d.audit,
    d.members, d.frontend, d.categories, d.workspaces, d.portal, d.events,
  );

  it('is not sent when the ticket mutes it, and is recorded as muted at INFO with the kind and who muted it', async () => {
    const { deps, sent, audit } = await world({ muted: [Notice.RECEIVED], setBy: SET_BY });
    await handler(deps).handle(event);

    expect(toContact(sent)).toHaveLength(0);
    const [entry] = mutedEntries(audit);
    expect(mutedEntries(audit)).toHaveLength(1);
    expect(entry.level).toBe('info');
    expect(entry.category).toBe('email');
    expect(entry.metadata).toMatchObject({ type: 'confirmation', reason: 'customer-notice-muted', notice: 'received', setBy: SET_BY, to: ['contact@example.com'] });
  });

  it.each([Notice.REPLY, Notice.STATUS_CHANGED, Notice.REOPENED, Notice.SATISFACTION_SURVEY])('is sent when the ticket mutes only %s', async (other) => {
    const { deps, sent, audit } = await world({ muted: [other], setBy: SET_BY });
    await handler(deps).handle(event);

    expect(toContact(sent)).toHaveLength(1);
    expect(mutedEntries(audit)).toHaveLength(0);
  });
});

describe('A status change email asks for the status-changed kind', () => {
  const event: StatusChangedEvent = {
    ticketId: 't-1', ticketName: 'Printer', oldStatus: TicketStatus.PENDING, newStatus: TicketStatus.IN_PROGRESS, oldStatusId: 'a', newStatusId: 'b',
    changedById: 'agent', workspaceId: WS, workspaceName: 'Acme', workspaceSlug: 'acme',
  };
  const handler = (d: Deps) => new StatusChangedHandler(
    d.emailService, d.users, d.notifications, d.preferences, d.ids, d.mailboxes, d.tickets, d.participants, d.senders, d.audit,
    d.frontend, d.members, d.portal, d.workspaces, d.events, d.statuses,
  );

  it('is not sent to the contact when the ticket mutes it, and is recorded as muted', async () => {
    const { deps, sent, audit } = await world({ muted: [Notice.STATUS_CHANGED], setBy: SET_BY });
    await handler(deps).handle(event);

    expect(toContact(sent)).toHaveLength(0);
    const entries = mutedEntries(audit);
    expect(entries).toHaveLength(1);
    expect(entries[0].level).toBe('info');
    expect(entries[0].metadata).toMatchObject({ type: 'status-change', reason: 'customer-notice-muted', notice: 'status-changed', setBy: SET_BY });
  });

  it('is sent when the ticket mutes another kind', async () => {
    const { deps, sent, audit } = await world({ muted: [Notice.REPLY, Notice.REOPENED, Notice.RECEIVED, Notice.SATISFACTION_SURVEY], setBy: SET_BY });
    await handler(deps).handle(event);

    expect(toContact(sent)).toHaveLength(1);
    expect(mutedEntries(audit)).toHaveLength(0);
  });
});

describe('A ticket nobody has going to work asks for an assignee', () => {
  const handler = (d: Deps) => new StatusChangedHandler(
    d.emailService, d.users, d.notifications, d.preferences, d.ids, d.mailboxes, d.tickets, d.participants, d.senders, d.audit,
    d.frontend, d.members, d.portal, d.workspaces, d.events, d.statuses,
  );
  const event = (changedById: string): StatusChangedEvent => ({
    ticketId: 't-1', ticketName: 'Printer', oldStatus: TicketStatus.PENDING, newStatus: TicketStatus.IN_PROGRESS, oldStatusId: 'a', newStatusId: 'b',
    changedById, workspaceId: WS, workspaceName: 'Acme', workspaceSlug: 'acme',
  });
  /** Whom each kind of in-app notice went to, after this person moved t-1, asked for by `reporterId`. */
  async function movedBy(changedById: string, reporterId = 'contact') {
    const { deps } = await world({ muted: [], setBy: SET_BY });
    deps.users.seed(user('admin'));
    deps.users.seed(user('sender'));
    deps.users.seed(Object.assign(user('root'), { isSystemAdmin: true }));
    deps.members.seed(new WorkspaceMember({ id: 'm-admin', workspaceId: WS, userId: 'admin', role: WorkspaceRole.ADMIN }));
    const ticket = await deps.tickets.findById('t-1');
    ticket.assignees = [];
    ticket.reporterId = reporterId;
    const notices: { userId: string; type: string }[] = [];
    deps.notifications = { create: async (n: { userId: string; type: string }) => { notices.push(n); } } as any;
    await handler(deps).handle(event(changedById));
    const to = (type: NotificationType) => notices.filter((n) => n.type === type).map((n) => n.userId).sort();
    return { needsAssignee: to(NotificationType.TICKET_UNASSIGNED), statusChanged: to(NotificationType.STATUS_CHANGED) };
  }

  it('tells the admins, never the customer whose reply moved it, member of the workspace or not', async () => {
    expect((await movedBy('contact')).needsAssignee).toEqual(['admin']);
    expect((await movedBy('sender', 'sender')).needsAssignee).toEqual(['admin']);
  });

  it('still tells the customer of the change itself when an agent makes it', async () => {
    expect((await movedBy('agent')).statusChanged).toContain('contact');
  });

  it('reminds the agent who moved it, also when they asked for it', async () => {
    expect((await movedBy('agent')).needsAssignee).toEqual(['admin', 'agent']);
    expect((await movedBy('agent', 'agent')).needsAssignee).toEqual(['admin', 'agent']);
  });

  it('reminds a system admin who is not a member, and an admin once', async () => {
    expect((await movedBy('root')).needsAssignee).toEqual(['admin', 'root']);
    expect((await movedBy('admin')).needsAssignee).toEqual(['admin']);
  });
});

describe('A reopened email asks for the reopened kind', () => {
  const event: TicketReopenedEvent = {
    ticketId: 't-1', ticketName: 'Printer', oldStatus: TicketStatus.RESOLVED, newStatus: TicketStatus.IN_PROGRESS, oldStatusId: 'a', newStatusId: 'b',
    reopenedById: 'agent', byRequester: false, reason: 'not-fixed', note: '', previousResolvedById: null, assignees: [], reopenCount: 1,
    workspaceId: WS, workspaceName: 'Acme', workspaceSlug: 'acme',
  } as TicketReopenedEvent;
  const handler = (d: Deps) => new TicketReopenedHandler(
    d.emailService, d.users, d.notifications, d.preferences, d.ids, d.mailboxes, d.tickets, d.participants, d.senders, d.audit,
    d.frontend, d.members, d.portal, d.workspaces, d.events, d.statuses,
  );

  it('is not sent to the contact when the ticket mutes it, and is recorded as muted', async () => {
    const { deps, sent, audit } = await world({ muted: [Notice.REOPENED], setBy: SET_BY });
    await handler(deps).handle(event);

    expect(toContact(sent)).toHaveLength(0);
    const entries = mutedEntries(audit);
    expect(entries).toHaveLength(1);
    expect(entries[0].metadata).toMatchObject({ type: 'ticket-reopened', reason: 'customer-notice-muted', notice: 'reopened', setBy: SET_BY });
  });

  it('is sent when the ticket mutes another kind', async () => {
    const { deps, sent, audit } = await world({ muted: [Notice.STATUS_CHANGED], setBy: SET_BY });
    await handler(deps).handle(event);

    expect(toContact(sent)).toHaveLength(1);
    expect(mutedEntries(audit)).toHaveLength(0);
  });
});
