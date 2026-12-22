import { agentAssignees } from '../../../src/ticket/domain/ticket-assignees';
import { Workspace } from '../../../src/workspace/domain/entities/workspace';
import { TicketCreatedHandler } from '../../../src/email/handlers/ticket-created.handler';
import { NewCommentHandler } from '../../../src/email/handlers/new-comment.handler';
import { TicketReopenedHandler } from '../../../src/email/handlers/ticket-reopened.handler';
import { NewCommentEvent, TicketCreatedEvent, TicketReopenedEvent } from '../../../src/email/domain/events';
import { SendEmailParams } from '../../../src/email/domain/email.service';
import { isCustomerSideOf } from '../../../src/email/domain/services/email-opt-outs';
import { isRequesterOnly } from '../../../src/ticket/domain/ticket-requester-side';
import { User } from '../../../src/user/domain/entities/user';
import { WorkspaceMember } from '../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../src/workspace/domain/enums/workspace-role.enum';
import { TicketStatus } from '../../../src/ticket/domain/enums/ticket-status.enum';
import { TicketSource } from '../../../src/ticket/domain/enums/ticket-source.enum';
import { TicketParticipant } from '../../../src/ticket/domain/entities/ticket-participant';
import { ParticipantRole } from '../../../src/ticket/domain/enums/participant-role.enum';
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
 * On a ticket, the part someone plays on it decides how they hear of it, not their role in the
 * workspace. An agent who asked for something (its requester, not its assignee) hears of it as
 * anyone who asks: the confirmation, public replies in the customer's thread, the survey. What only
 * the team hears of reaches them only when they also follow it or are mentioned, and then as the
 * team. Once it is assigned to them it is their work: they hear of it as the team.
 */
const WS = 'ws';

const user = (id: string) => new User({
  id, email: `${id}@example.com`, password: 'x', firstName: id, lastName: '', isActive: true, isSystemAdmin: false,
  isEmailVerified: true, language: 'en', theme: 'system', emailsDisabled: false,
});

/** Acme: an agent ("asker") who asked for t-1, the agent who has it, and an admin. */
async function world(ticket: { assigneeId?: string | null; source?: TicketSource; status?: TicketStatus } = {}) {
  const members = new MockWorkspaceMemberRepository();
  members.seed(new WorkspaceMember({ id: 'm-asker', workspaceId: WS, userId: 'asker', role: WorkspaceRole.AGENT }));
  members.seed(new WorkspaceMember({ id: 'm-agent', workspaceId: WS, userId: 'agent', role: WorkspaceRole.AGENT }));
  members.seed(new WorkspaceMember({ id: 'm-admin', workspaceId: WS, userId: 'admin', role: WorkspaceRole.ADMIN }));
  const users = new MockUserRepository();
  for (const id of ['asker', 'agent', 'admin']) users.seed(user(id));
  const tickets = new MockTicketRepository();
  const t = makeTicket({ id: 't-1', workspaceId: WS, reporterId: 'asker', assigneeId: ticket.assigneeId === undefined ? 'agent' : ticket.assigneeId, status: ticket.status ?? TicketStatus.IN_PROGRESS });
  if (ticket.source) t.source = ticket.source;
  await tickets.create(t);
  const sent: SendEmailParams[] = [];
  const emailService = { send: async (p: SendEmailParams) => { sent.push(p); return { success: true }; } };
  const participants = new MockTicketParticipantRepository();
  const preferences = new MockNotificationPreferenceRepository();
  const audit = new MockAuditLogRepository();
  const deps = {
    emailService: emailService as any,
    users: users as any,
    notifications: { create: async () => undefined } as any,
    preferences: preferences as any,
    ids: new FakeIdGenerator() as any,
    mailboxes: new MockMailboxRepository() as any,
    tickets: tickets as any,
    participants: participants as any,
    senders: { findByWorkspaceId: async () => null } as any,
    audit: audit as any,
    members: members as any,
    frontend: { resolve: async () => 'https://app.example', links: async (_id: string, slug: string) => new WorkspaceLinks('https://app.example', slug, false) } as any,
    categories: { findById: async () => null } as any,
    workspaces: { findById: async (id: string) => new Workspace({ id, name: 'Acme', slug: 'acme', description: '' }) } as any,
    portal: new MockTicketPortalAccessRepository() as any,
    attachments: { findByCommentId: async () => [] } as any,
    events: new FakeEventPublisher() as any,
    statuses: { findById: async () => null } as any,
  };
  return { deps, sent, participants, preferences, audit, members };
}
type Deps = Awaited<ReturnType<typeof world>>['deps'];

const to = (sent: SendEmailParams[], who: string) => sent.filter((s) => ([] as string[]).concat(s.to).includes(`${who}@example.com`));
/** The team's copy is the helpdesk writing (auto-generated); the customer's is a person's reply. */
const asTeam = (p: SendEmailParams) => p.headers?.['Auto-Submitted'] === 'auto-generated';
/** The emails recorded of this kind to this person. */
const recorded = (audit: MockAuditLogRepository, type: string, who: string) => audit.entries.filter((e) => {
  const m = e.metadata as { type?: string; to?: string[] };
  return m?.type === type && (m.to ?? []).includes(`${who}@example.com`);
});

describe('The part played on a ticket', () => {
  const ticket = (assigneeId: string | null, source = TicketSource.PORTAL) => ({ reporterId: 'asker', assignees: agentAssignees(assigneeId), source });

  it('makes its requester its customer side while someone else (or nobody) has it', () => {
    expect(isRequesterOnly(ticket('agent'), 'asker')).toBe(true);
    expect(isRequesterOnly(ticket(null), 'asker')).toBe(true);
    expect(isCustomerSideOf(ticket('agent'), { role: WorkspaceRole.AGENT }, user('asker'))).toBe(true);
  });

  it('makes a requester who has it assigned the team on it', () => {
    expect(isRequesterOnly(ticket('asker'), 'asker')).toBe(false);
    expect(isCustomerSideOf(ticket('asker'), { role: WorkspaceRole.AGENT }, user('asker'))).toBe(false);
  });

  it('leaves the key creator of a ticket opened through the API to their role', () => {
    expect(isRequesterOnly(ticket(null, TicketSource.API), 'asker')).toBe(false);
  });

  it('leaves everyone else to their role in the workspace', () => {
    expect(isRequesterOnly(ticket('agent'), 'agent')).toBe(false);
    expect(isCustomerSideOf(ticket('agent'), { role: WorkspaceRole.AGENT }, user('agent'))).toBe(false);
    expect(isCustomerSideOf(ticket('agent'), { role: WorkspaceRole.USER }, user('contact'))).toBe(true);
    // An installation admin who asked for it is its customer side too; on anything else, never
    expect(isCustomerSideOf(ticket('agent'), null, { ...user('asker'), isSystemAdmin: true, getId: () => 'asker' })).toBe(true);
    expect(isCustomerSideOf(ticket('agent'), null, { ...user('root'), isSystemAdmin: true, getId: () => 'root' })).toBe(false);
  });
});

describe('An agent who opens a ticket for themselves', () => {
  const event: TicketCreatedEvent = {
    ticketId: 't-1', ticketName: 'VPN', priority: 'medium', categoryId: '', reporterId: 'asker', reporterName: 'Asker',
    workspaceId: WS, workspaceName: 'Acme', workspaceSlug: 'acme', portalToken: 'portal-token', source: 'portal',
  };
  const handler = (d: Deps) => new TicketCreatedHandler(
    d.emailService, d.users, d.notifications, d.preferences, d.ids, d.mailboxes, d.tickets, d.participants, d.senders, d.audit,
    d.members, d.frontend, d.categories, d.workspaces, d.portal, d.events,
  );

  it('gets the confirmation as anyone who asks, and not the team\'s "new ticket" notice', async () => {
    const { deps, audit } = await world({ assigneeId: null });
    await handler(deps).handle(event);

    expect(recorded(audit, 'confirmation', 'asker')).toHaveLength(1);
    expect(recorded(audit, 'ticket-notification', 'asker')).toHaveLength(0);
    // The team hears of it as of any new ticket
    expect(recorded(audit, 'ticket-notification', 'admin')).toHaveLength(1);
  });

  it('gets the confirmation whatever their "my own actions" switch says, as any customer does', async () => {
    const { deps, audit, preferences } = await world({ assigneeId: null });
    preferences.seed({ userId: 'asker', emailOwnActions: false } as any);
    await handler(deps).handle(event);

    expect(recorded(audit, 'confirmation', 'asker')).toHaveLength(1);
  });

  it('gets no confirmation when it is assigned to them from the start: it is their work', async () => {
    const { deps, audit } = await world({ assigneeId: 'asker' });
    await handler(deps).handle(event);

    expect(recorded(audit, 'confirmation', 'asker')).toHaveLength(0);
  });

  it('through the API without naming a customer gets no confirmation: the key creator only registers it', async () => {
    const { deps, audit } = await world({ assigneeId: null, source: TicketSource.API });
    await handler(deps).handle(event);

    expect(recorded(audit, 'confirmation', 'asker')).toHaveLength(0);
  });
});

describe('Comments on a ticket an agent asked for', () => {
  const handler = (d: Deps) => new NewCommentHandler(
    d.emailService, d.users, d.notifications, d.preferences, d.ids, d.mailboxes, d.tickets, d.participants, d.senders, d.audit,
    d.frontend, d.members, d.portal, d.attachments, d.workspaces, d.events,
  );
  const event = (authorId: string, extra: Partial<NewCommentEvent> = {}): NewCommentEvent => ({
    ticketId: 't-1', ticketName: 'VPN', ticketNumber: 'T-1', commentId: `c-${authorId}`, authorId, authorName: authorId,
    commentContent: '<p>Try again now</p>', assignees: agentAssignees('agent'), mentionedUserIds: [], workspaceId: WS, workspaceName: 'Acme', workspaceSlug: 'acme', ...extra,
  });
  const follow = (participants: MockTicketParticipantRepository, userId: string) =>
    participants.seed(new TicketParticipant({ id: `p-${userId}`, ticketId: 't-1', userId, role: ParticipantRole.FOLLOWER }));

  it('a public reply reaches the requester as a customer\'s copy, in their thread', async () => {
    const { deps, sent } = await world();
    await handler(deps).handle(event('agent'));

    const [reply] = to(sent, 'asker');
    expect(reply).toBeDefined();
    expect(asTeam(reply)).toBe(false);
  });

  it('a public reply reaches a requester who also follows it once, as a customer\'s copy', async () => {
    const { deps, sent, participants } = await world();
    follow(participants, 'asker');
    await handler(deps).handle(event('agent'));

    expect(to(sent, 'asker')).toHaveLength(1);
    expect(asTeam(to(sent, 'asker')[0])).toBe(false);
  });

  it('an internal note never reaches a requester who only asked for it', async () => {
    const { deps, sent } = await world();
    await handler(deps).handle(event('agent', { internal: true }));

    expect(to(sent, 'asker')).toHaveLength(0);
  });

  it('an internal note never reaches a requester who only follows it: following is not working on it', async () => {
    const { deps, sent, participants } = await world();
    follow(participants, 'asker');
    await handler(deps).handle(event('agent', { internal: true }));

    expect(to(sent, 'asker')).toHaveLength(0);
  });

  it('an internal note reaches a requester who collaborates on it, as the team\'s copy', async () => {
    const { deps, sent, participants } = await world();
    participants.seed(new TicketParticipant({ id: 'p-asker', ticketId: 't-1', userId: 'asker', role: ParticipantRole.COLLABORATOR }));
    await handler(deps).handle(event('agent', { internal: true }));

    const [note] = to(sent, 'asker');
    expect(note).toBeDefined();
    expect(asTeam(note)).toBe(true);
    expect(note.subject).toMatch(/\[Internal note\]/);
  });

  it('an internal note mentioning the requester reaches them as the team', async () => {
    const { deps, sent } = await world();
    await handler(deps).handle(event('agent', { internal: true, mentionedUserIds: ['asker'] }));

    const [note] = to(sent, 'asker');
    expect(note).toBeDefined();
    expect(asTeam(note)).toBe(true);
  });

  it('every reply reaches a requester who has it assigned as the team\'s copy', async () => {
    const { deps, sent } = await world({ assigneeId: 'asker' });
    await handler(deps).handle(event('admin'));

    const [reply] = to(sent, 'asker');
    expect(reply).toBeDefined();
    expect(asTeam(reply)).toBe(true);
  });

  it('the requester never hears of their own reply, as a customer does not', async () => {
    const { deps, sent } = await world();
    await handler(deps).handle(event('asker'));

    expect(to(sent, 'asker')).toHaveLength(0);
    expect(to(sent, 'agent')).toHaveLength(1);
  });

  it('an internal note by a requester who is an admin never reaches the admins as an unattended answer', async () => {
    const { deps, audit, members } = await world({ assigneeId: null });
    (await members.findByWorkspaceAndUser(WS, 'asker'))!.role = WorkspaceRole.ADMIN;
    await handler(deps).handle(event('asker', { internal: true }));

    expect(audit.entries.filter((e) => (e.metadata as Record<string, unknown>)?.type === 'unattended-reply')).toHaveLength(0);
  });

  it('what the requester writes on a ticket nobody has reaches the admins as an unattended answer', async () => {
    const { deps, audit } = await world({ assigneeId: null });
    await handler(deps).handle(event('asker'));

    const unattended = audit.entries.filter((e) => (e.metadata as Record<string, unknown>)?.type === 'unattended-reply');
    expect(unattended.length).toBeGreaterThan(0);
  });
});

describe('A reopened ticket an agent asked for', () => {
  const event = (reopenedById: string): TicketReopenedEvent => ({
    ticketId: 't-1', ticketName: 'VPN', oldStatus: TicketStatus.RESOLVED, newStatus: TicketStatus.IN_PROGRESS, oldStatusId: 'a', newStatusId: 'b',
    reopenedById, byRequester: false, reason: 'not-fixed', note: 'Still drops every hour', previousResolvedById: null, assignees: [], reopenCount: 1,
    workspaceId: WS, workspaceName: 'Acme', workspaceSlug: 'acme',
  } as TicketReopenedEvent);
  const handler = (d: Deps) => new TicketReopenedHandler(
    d.emailService, d.users, d.notifications, d.preferences, d.ids, d.mailboxes, d.tickets, d.participants, d.senders, d.audit,
    d.frontend, d.members, d.portal, d.workspaces, d.events, d.statuses,
  );

  it('never reaches the requester who reopened it themselves', async () => {
    const { deps, sent } = await world();
    await handler(deps).handle(event('asker'));

    expect(to(sent, 'asker')).toHaveLength(0);
  });

  it('reaches the requester without the team\'s note', async () => {
    const { deps, sent } = await world();
    await handler(deps).handle(event('admin'));

    const [mine] = to(sent, 'asker');
    expect(mine).toBeDefined();
    expect(mine.html).not.toContain('Still drops every hour');
  });

  it('reaches a requester who has it assigned with the reason and the note: they work on it', async () => {
    const { deps, sent } = await world({ assigneeId: 'asker' });
    await handler(deps).handle(event('admin'));

    const [mine] = to(sent, 'asker');
    expect(mine).toBeDefined();
    expect(mine.html).toContain('Still drops every hour');
  });
});
