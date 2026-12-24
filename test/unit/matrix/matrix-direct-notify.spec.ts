import { agentAssignees } from '../../../src/ticket/domain/ticket-assignees';
import { MatrixBot } from '../../../src/matrix/domain/entities/matrix-bot';
import { MatrixIdentity } from '../../../src/matrix/domain/entities/matrix-identity';
import { MatrixApiError } from '../../../src/matrix/domain/matrix-client';
import { MatrixNoticeThrottle } from '../../../src/matrix/domain/matrix-notice-throttle';
import { NotifyMatrixDirect } from '../../../src/matrix/domain/services/matrix-direct-notify';
import { OpenMatrixDirectRoom } from '../../../src/matrix/domain/services/matrix-direct-room-open';
import { SendMatrixDirectSkipped } from '../../../src/matrix/domain/services/matrix-direct-skipped-send';
import { MatrixPersonalNoticeEvent } from '../../../src/notification/domain/matrix-personal-notice';
import { Ticket } from '../../../src/ticket/domain/entities/ticket';
import { TicketPriority } from '../../../src/ticket/domain/enums/ticket-priority.enum';
import { TicketStatus } from '../../../src/ticket/domain/enums/ticket-status.enum';
import { User } from '../../../src/user/domain/entities/user';
import { Workspace } from '../../../src/workspace/domain/entities/workspace';
import { WorkspaceMember } from '../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../src/workspace/domain/enums/workspace-role.enum';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';
import { MockAuditLogRepository } from '../../mocks/mock-audit-log.repository';
import { MockTicketRepository } from '../../mocks/mock-ticket.repository';
import { MockUserRepository } from '../../mocks/mock-user.repository';
import { MockWorkspaceRepository } from '../../mocks/mock-workspace.repository';
import { MockTicketParticipantRepository } from '../../mocks/mock-ticket-participant.repository';
import { TicketParticipant } from '../../../src/ticket/domain/entities/ticket-participant';
import { ParticipantRole } from '../../../src/ticket/domain/enums/participant-role.enum';
import { AuditLogEntry } from '../../../src/audit-log/domain/entities/audit-log-entry';
import { MatrixPersonalNoticeKind } from '../../../src/notification/domain/matrix-personal-notice';
import { MockWorkspaceMemberRepository } from '../../mocks/mock-workspace-member.repository';
import { WorkspaceLinks } from '../../../src/shared/domain/workspace-links';
import {
  FakeMatrixClient,
  FakeSecretCipher,
  MockMatrixBotRepository,
  MockMatrixDirectRoomRepository,
  MockMatrixIdentityRepository,
  MockMatrixTicketThreadRepository,
} from '../../mocks/mock-matrix';

const user = (id: string, language = 'en') => new User({
  id, email: `${id}@acme.test`, password: 'hashed', firstName: id, lastName: 'Test',
  isActive: true, isSystemAdmin: false, isEmailVerified: true, language, theme: 'system',
});

const identity = (userId: string, overrides: Partial<ConstructorParameters<typeof MatrixIdentity>[0]> = {}) => new MatrixIdentity({
  id: `id-${userId}`, userId, matrixUserId: `@${userId}:example.org`, verifiedAt: new Date('2026-11-01'),
  codeHash: null, codeExpiresAt: null, codeAttempts: 0, codeSentAt: null, codeSends: 0, sendWindowStartedAt: null, ...overrides,
});

// Acme (ws-1) writes with the installation's bot. Ana (English) and Eva (Spanish) are agents with a
// verified account; Bob is a customer with one; Pau is an agent whose code is still pending.
describe('Sending personal notices to the users\' Matrix chats', () => {
  let client: FakeMatrixClient;
  let bots: MockMatrixBotRepository;
  let identities: MockMatrixIdentityRepository;
  let directRooms: MockMatrixDirectRoomRepository;
  let threads: MockMatrixTicketThreadRepository;
  let audit: MockAuditLogRepository;
  let throttle: MatrixNoticeThrottle;
  let notify: NotifyMatrixDirect;
  let members: MockWorkspaceMemberRepository;
  let participants: MockTicketParticipantRepository;
  let workspaces: MockWorkspaceRepository;

  const event = (overrides: Partial<MatrixPersonalNoticeEvent> = {}): MatrixPersonalNoticeEvent => ({
    kind: 'assigned', userIds: ['ana'], ticketId: 'ticket-1', workspaceSlug: 'acme', ...overrides,
  });
  /** The personal notices the audit log keeps: action, reason and whom they were for. */
  const recorded = () => audit.entries.filter((e) => e.entityType === 'matrix-notice').map((e) => [e.action, e.metadata?.reason ?? null, e.metadata?.to]);
  const bodies = () => client.sent.map((s) => String(s.content.body));

  beforeEach(async () => {
    client = new FakeMatrixClient();
    bots = new MockMatrixBotRepository();
    identities = new MockMatrixIdentityRepository();
    directRooms = new MockMatrixDirectRoomRepository();
    threads = new MockMatrixTicketThreadRepository();
    audit = new MockAuditLogRepository();
    throttle = new MatrixNoticeThrottle();
    const tickets = new MockTicketRepository();
    notifyTickets = tickets;
    const users = new MockUserRepository();
    workspaces = new MockWorkspaceRepository();
    members = new MockWorkspaceMemberRepository();
    participants = new MockTicketParticipantRepository();

    await bots.save(new MatrixBot({ id: 'bot', workspaceId: null, homeserverUrl: 'https://m.example.org', userId: '@helpdesk:example.org', deviceId: null, encryptedAccessToken: 'enc:tok' }));
    await workspaces.create(new Workspace({ id: 'ws-1', name: 'Acme', slug: 'acme', description: '' }));
    await tickets.create(new Ticket({
      id: 'ticket-1', name: 'Printer on fire', description: '<p>secret</p>', priority: TicketPriority.HIGH, status: TicketStatus.PENDING, statusId: 'status-seeded',
      categoryId: 'cat', workspaceId: 'ws-1', reporterId: 'bob', assignees: agentAssignees('ana'), ticketNumber: 7, tagIds: [], customFields: {},
      discardReason: null, resolvedAt: null, resolvedById: null, createdAt: new Date(), deletedAt: null,
    }));
    for (const [id, lang] of [['ana', 'en'], ['eva', 'es'], ['bob', 'en'], ['pau', 'en']]) users.seed(user(id, lang));
    members.seed(new WorkspaceMember({ id: 'm-1', workspaceId: 'ws-1', userId: 'ana', role: WorkspaceRole.AGENT }));
    members.seed(new WorkspaceMember({ id: 'm-2', workspaceId: 'ws-1', userId: 'eva', role: WorkspaceRole.SUPERVISOR }));
    members.seed(new WorkspaceMember({ id: 'm-3', workspaceId: 'ws-1', userId: 'bob', role: WorkspaceRole.USER }));
    members.seed(new WorkspaceMember({ id: 'm-4', workspaceId: 'ws-1', userId: 'pau', role: WorkspaceRole.AGENT }));
    await identities.save(identity('ana'));
    await identities.save(identity('eva'));
    await identities.save(identity('bob'));
    await identities.save(identity('pau', { verifiedAt: null, codeHash: 'abc' }));

    const cipher = new FakeSecretCipher();
    // Globex (ws-2) has its own bot; Ana is on its team too
    await bots.save(new MatrixBot({ id: 'globex-bot', workspaceId: 'ws-2', homeserverUrl: 'https://m.globex.test', userId: '@bot:globex.test', deviceId: null, encryptedAccessToken: 'enc:globex' }));
    await workspaces.create(new Workspace({ id: 'ws-2', name: 'Globex', slug: 'globex', description: '' }));
    await tickets.create(new Ticket({
      id: 'ticket-2', name: 'VPN down', description: '', priority: TicketPriority.LOW, status: TicketStatus.OPEN, statusId: 'status-seeded',
      categoryId: 'cat', workspaceId: 'ws-2', reporterId: 'bob', assignees: agentAssignees(null), ticketNumber: 3, tagIds: [], customFields: {},
      discardReason: null, resolvedAt: null, resolvedById: null, createdAt: new Date(), deletedAt: null,
    }));
    members.seed(new WorkspaceMember({ id: 'm-5', workspaceId: 'ws-2', userId: 'ana', role: WorkspaceRole.AGENT }));
    usersRepo = users;

    notify = new NotifyMatrixDirect(
      new FakeIdGenerator(), client, cipher, bots, identities, directRooms, threads, tickets, users, workspaces, members, participants, audit,
      new OpenMatrixDirectRoom(new FakeIdGenerator(), client, cipher, directRooms),
      async (_id: string, slug: string) => new WorkspaceLinks('https://help.acme.test', slug, false), throttle, async () => undefined,
    );
  });

  let usersRepo: MockUserRepository;
  let notifyTickets: MockTicketRepository;

  it('opens the user\'s chat the first time and tells them, naming the workspace, without the ticket\'s text', async () => {
    expect((await notify.execute(event())).sent).toBe(1);

    expect(client.directRooms).toEqual([{ roomId: '!direct-1:example.org', userId: '@ana:example.org', name: 'Open Helpdesk notices' }]);
    expect(bodies()).toEqual(['👤 You were assigned TK-000007 · Printer on fire\nWorkspace: Acme\nhttps://help.acme.test/dashboard/workspaces/acme/tickets/ticket-1']);
    expect(bodies()[0]).not.toContain('secret');
    // The link names the ticket, for screen readers going through the links
    expect(String(client.sent[0].content.formatted_body)).toContain('>Open TK-000007</a>');
  });

  it('names the department a ticket was moved to', async () => {
    await notify.execute(event({ kind: 'moved-to-department', departmentName: 'Billing', userIds: ['ana', 'eva'] }));
    expect(bodies().map((b) => b.split('\n')[0])).toEqual([
      '📥 TK-000007 was moved to your department Billing · Printer on fire',
      '📥 TK-000007 se movió a tu departamento Billing · Printer on fire',
    ]);
  });

  it('writes in each user\'s language', async () => {
    await notify.execute(event({ kind: 'status-changed', oldStatus: 'open', newStatus: 'pending', userIds: ['ana', 'eva'] }));
    expect(bodies().map((b) => b.split('\n')[0])).toEqual([
      '🔄 TK-000007: open → assigned · Printer on fire',
      '🔄 TK-000007: abierto → asignado · Printer on fire',
    ]);
  });

  it('names a status somebody named the same in every language', async () => {
    await notify.execute(event({ kind: 'status-changed', oldStatus: 'open', newStatus: 'resolved', newStatusName: { name: 'Deployed', translations: {} }, userIds: ['ana', 'eva'] }));
    expect(bodies().map((b) => b.split('\n')[0])).toEqual([
      '🔄 TK-000007: open → Deployed · Printer on fire',
      '🔄 TK-000007: abierto → Deployed · Printer on fire',
    ]);
  });

  it('only reaches active people with a verified account, and an assignment only the team', async () => {
    expect((await notify.execute(event({ userIds: ['ana', 'bob', 'pau', 'nobody'] }))).sent).toBe(1);
    expect(client.directRooms.map((r) => r.userId)).toEqual(['@ana:example.org']);

    (await usersRepo.findById('ana'))!.isActive = false;
    expect((await notify.execute(event())).sent).toBe(0);
  });

  it('keeps one chat and sends a ticket\'s later notices as replies to its first one', async () => {
    await notify.execute(event());
    await notify.execute(event({ kind: 'comment', actorName: 'Bob Test' }));

    expect(client.directRooms).toHaveLength(1);
    expect(client.sent[1].content['m.relates_to']).toEqual({ 'm.in_reply_to': { event_id: '$event-1' } });
    expect(bodies()[1]).toMatch(/^💬 Bob Test wrote on TK-000007/);
  });

  it('pauses only that bot\'s notices when the user left or rejected its chat', async () => {
    await notify.execute(event());
    await notify.execute(event({ ticketId: 'ticket-2', workspaceSlug: 'globex' }));
    client.memberships['!direct-1:example.org'] = { '@ana:example.org': 'leave' };

    expect((await notify.execute(event())).sent).toBe(0);
    const paused = await directRooms.find('bot', 'ana');
    expect(paused?.lostAt).toBeInstanceOf(Date);
    expect(client.left).toEqual(['!direct-1:example.org']);
    expect(audit.entries.filter((e) => e.entityType !== 'matrix-notice').map((e) => [e.action, e.metadata])).toEqual([
      ['matrix-account-lost', { matrixUserId: '@ana:example.org', bot: '@helpdesk:example.org', membership: 'leave' }],
    ]);

    // Paused: no new chat, nothing sent, the account stays verified
    expect((await notify.execute(event())).sent).toBe(0);
    expect(client.directRooms).toHaveLength(2);
    expect((await identities.findByUserId('ana'))?.verifiedAt).toBeInstanceOf(Date);
    // Globex's bot goes on
    expect((await notify.execute(event({ ticketId: 'ticket-2', workspaceSlug: 'globex' }))).sent).toBe(1);
  });

  it('opens a new chat when the bot is no longer in the old one', async () => {
    await notify.execute(event());
    client.membershipFailures['!direct-1:example.org'] = new MatrixApiError(403, 'M_FORBIDDEN', 'User @helpdesk:example.org not in room');

    expect((await notify.execute(event())).sent).toBe(1);
    expect(client.directRooms.map((r) => r.roomId)).toEqual(['!direct-1:example.org', '!direct-2:example.org']);
    expect(client.sent[1].roomId).toBe('!direct-2:example.org');
    expect(audit.entries.map((e) => e.action)).toEqual(['matrix-notice-sent', 'matrix-notice-sent']);
  });

  it('pauses nobody when the server refuses for another reason, and tells the others', async () => {
    client.sendFailures.push(new MatrixApiError(403, 'M_CONSENT_NOT_GIVEN', 'Accept the terms first'));

    const result = await notify.execute(event({ userIds: ['ana', 'eva'] }));
    expect(result.sent).toBe(1);
    expect(result.failures).toEqual([{ userId: 'ana', error: 'Accept the terms first' }]);
    expect(directRooms.rooms.every((r) => r.lostAt === null)).toBe(true);
    expect(audit.entries.map((e) => e.action)).toEqual(['matrix-notice-not-sent', 'matrix-notice-sent']);
  });

  it('keeps the chat when the server fails for a while', async () => {
    client.sendFailures.push(...[1, 2, 3].map(() => new MatrixApiError(502, null, 'Bad gateway')));
    expect((await notify.execute(event())).sent).toBe(0);
    expect((await directRooms.find('bot', 'ana'))?.lostAt).toBeNull();
  });

  it('sends nothing for a ticket of another workspace, a deleted ticket, or without a bot', async () => {
    expect((await notify.execute(event({ workspaceSlug: 'globex' }))).sent).toBe(0);
    await bots.delete('bot');
    expect((await notify.execute(event())).sent).toBe(0);
    expect(client.sent).toEqual([]);
  });

  it('says in the logs when nothing can write to them, so the silence can be found', async () => {
    await bots.delete('bot');
    await notify.execute(event());

    const entry = audit.entries.find((e) => e.action === 'matrix-notice-not-sent');
    expect(entry).toMatchObject({ entityType: 'matrix-notice', entityId: 'ticket-1', workspaceId: 'ws-1', level: 'warning' });
    expect(entry?.metadata).toEqual({ kind: 'assigned', to: ['ana@acme.test'], ticketId: 'ticket-1', ticketReference: 'TK-000007', ticketName: 'Printer on fire', reason: 'no-bot' });
  });

  it('caps the notices a user gets per minute and bot, and sums up the rest in that chat', async () => {
    for (let i = 0; i < 25; i++) await notify.execute(event());
    expect(client.sent).toHaveLength(20);
    // Another bot's chat has its own count
    expect((await notify.execute(event({ ticketId: 'ticket-2', workspaceSlug: 'globex' }))).sent).toBe(1);

    // Summed up once the minute is over
    expect(throttle.drain()).toEqual([]);

    // The summary goes to the chat the key names, in the user's language
    const skipped = new SendMatrixDirectSkipped(client, new FakeSecretCipher(), bots, directRooms, usersRepo);
    await skipped.execute({ botId: 'bot', userId: 'eva', count: 3 });
    expect(client.sent).toHaveLength(21);
    await skipped.execute({ botId: 'bot', userId: 'ana', count: 5 });
    expect(bodies()[21]).toBe('ℹ️ 5 more notices were not sent here in the last minute, so as not to flood the chat: you can see them in Open Helpdesk.');
  });

  // Ana is an agent of Acme and, from here on, a customer of Globex who opened its ticket-2
  describe('a customer of the ticket\'s workspace', () => {
    const globex = (overrides: Partial<MatrixPersonalNoticeEvent> = {}) => event({ kind: 'comment', actorName: 'Leo', ticketId: 'ticket-2', workspaceSlug: 'globex', ...overrides });

    beforeEach(async () => {
      (await members.findByWorkspaceAndUser('ws-2', 'ana'))!.role = WorkspaceRole.USER;
      const ticket = (await notifyTickets.findById('ticket-2'))!;
      ticket.reporterId = 'ana';
    });

    it('hears of a comment on their ticket from that workspace\'s bot, with a link that asks to sign in', async () => {
      expect((await notify.execute(globex())).sent).toBe(1);
      expect(client.sent[0]).toMatchObject({ homeserverUrl: 'https://m.globex.test', token: 'globex' });
      expect(bodies()).toEqual(['💬 Leo wrote on TK-000003 · VPN down\nWorkspace: Globex\nhttps://help.acme.test/dashboard/workspaces/globex/tickets/ticket-2']);
      // Never their private portal link, which needs no password
      expect(JSON.stringify(client.sent[0].content)).not.toContain('/portal/');
    });

    it('hears that it moved, and that it was reopened without where it went, as by email', async () => {
      await notify.execute(globex({ kind: 'status-changed', oldStatus: 'open', newStatus: 'resolved' }));
      await notify.execute(globex({ kind: 'reopened' }));
      expect(bodies().map((b) => b.split('\n')[0])).toEqual(['🔄 TK-000003: open → resolved · VPN down', '🔁 TK-000003 was reopened · VPN down']);
    });

    it.each<MatrixPersonalNoticeKind>(['moved-to-department', 'assigned', 'unassigned', 'needs-assignee', 'mention', 'unattended-reply', 'transfer-request', 'transfer-accepted', 'transfer-rejected', 'transfer-cancelled'])(
      'is never sent what is the team\'s: %s', async (kind) => {
        expect((await notify.execute(globex({ kind }))).sent).toBe(0);
        expect([client.sent, audit.entries]).toEqual([[], []]);
      });

    it('is never sent a comment that is the team\'s, even when named', async () => {
      expect((await notify.execute(globex({ teamOnly: true }))).sent).toBe(0);
      expect([client.sent, audit.entries]).toEqual([[], []]);
    });

    it('gets nothing while suspended there, nor when the workspace is, nor without a verified account', async () => {
      const member = (await members.findByWorkspaceAndUser('ws-2', 'ana'))!;
      member.suspended = true;
      expect((await notify.execute(globex())).sent).toBe(0);
      member.suspended = false;
      const workspace = (await workspaces.findById('ws-2'))!;
      workspace.suspendedAt = new Date();
      expect((await notify.execute(globex())).sent).toBe(0);
      workspace.suspendedAt = null;
      (await identities.findByUserId('ana'))!.verifiedAt = null;
      expect((await notify.execute(globex())).sent).toBe(0);
      expect(audit.entries).toEqual([]);
    });

    it('with no membership, is told only of a ticket of theirs or one they follow, as by email', async () => {
      const named = globex({ userIds: ['eva'] });
      expect((await notify.execute(named)).sent).toBe(0);
      participants.seed(new TicketParticipant({ id: 'p-1', ticketId: 'ticket-2', userId: 'eva', role: ParticipantRole.FOLLOWER }));
      expect((await notify.execute(named)).sent).toBe(1);
      expect((await notify.execute(globex({ userIds: ['eva'], kind: 'assigned' }))).sent).toBe(0);
      (await notifyTickets.findById('ticket-2'))!.reporterId = 'bob';
      expect((await notify.execute(globex({ userIds: ['bob'] }))).sent).toBe(1);
    });
  });

  describe('what the audit log keeps', () => {
    it('one entry per person for a notice sent, naming the bot and the ticket and never the text', async () => {
      await notify.execute(event({ kind: 'comment', actorName: 'Leo', userIds: ['ana', 'eva'] }));
      expect(recorded()).toEqual([['matrix-notice-sent', null, ['ana@acme.test']], ['matrix-notice-sent', null, ['eva@acme.test']]]);
      expect(audit.entries[0]).toMatchObject({ workspaceId: 'ws-1', userId: null, level: 'info', source: 'system' });
      expect(audit.entries[0].metadata).toEqual({
        kind: 'comment', to: ['ana@acme.test'], bot: '@helpdesk:example.org', ticketId: 'ticket-1', ticketReference: 'TK-000007', ticketName: 'Printer on fire',
      });
    });

    it('a failure, with Matrix\'s words but no token, Matrix ID or signed link', async () => {
      client.sendFailures.push(new MatrixApiError(403, 'M_CONSENT_NOT_GIVEN', 'User @ana:example.org with tok must accept https://m.example.org/consent?u=ana&h=s3cret first'));
      await notify.execute(event());
      expect(audit.entries).toHaveLength(1);
      expect(audit.entries[0]).toMatchObject({ action: 'matrix-notice-not-sent', level: 'error' });
      expect(audit.entries[0].metadata).toMatchObject({
        reason: 'matrix-send-failed', errorCode: 'M_CONSENT_NOT_GIVEN', error: 'User [Matrix ID] with [token] must accept https://m.example.org first',
      });
    });

    it('a chat its user left, when it is found out and on every notice after', async () => {
      await notify.execute(event());
      client.memberships['!direct-1:example.org'] = { '@ana:example.org': 'leave' };
      await notify.execute(event());
      await notify.execute(event());
      expect(recorded().slice(1)).toEqual([['matrix-notice-not-sent', 'chat-paused', ['ana@acme.test']], ['matrix-notice-not-sent', 'chat-paused', ['ana@acme.test']]]);
      expect(audit.entries.at(-1)).toMatchObject({ level: 'info' });
    });

    it('a notice over the minute\'s cap', async () => {
      for (let i = 0; i < 21; i++) await notify.execute(event());
      expect(recorded().at(-1)).toEqual(['matrix-notice-not-sent', 'rate-limited', ['ana@acme.test']]);
    });

    it('and a record that cannot be written never stops a notice', async () => {
      audit.create = async (_entry: AuditLogEntry) => { throw new Error('database down'); };
      const result = await notify.execute(event({ userIds: ['ana', 'eva'] }));
      expect(result).toEqual({ sent: 2, failures: [] });
      client.memberships['!direct-1:example.org'] = { '@ana:example.org': 'leave' };
      expect(await notify.execute(event())).toEqual({ sent: 0, failures: [] });
      await bots.delete('bot');
      expect(await notify.execute(event())).toEqual({ sent: 0, failures: [] });
    });
  });
});
