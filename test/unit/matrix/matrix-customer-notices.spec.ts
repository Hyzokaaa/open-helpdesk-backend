import { MatrixBot } from '../../../src/matrix/domain/entities/matrix-bot';
import { MatrixIdentity } from '../../../src/matrix/domain/entities/matrix-identity';
import { MatrixNoticeThrottle } from '../../../src/matrix/domain/matrix-notice-throttle';
import { NotifyMatrixDirect } from '../../../src/matrix/domain/services/matrix-direct-notify';
import { OpenMatrixDirectRoom } from '../../../src/matrix/domain/services/matrix-direct-room-open';
import { MATRIX_PERSONAL_NOTICE_EVENT, MatrixPersonalNoticeEvent } from '../../../src/notification/domain/matrix-personal-notice';
import { NotificationPreference } from '../../../src/notification/domain/entities/notification-preference';
import { NewCommentHandler } from '../../../src/email/handlers/new-comment.handler';
import { StatusChangedHandler } from '../../../src/email/handlers/status-changed.handler';
import { TicketReopenedHandler } from '../../../src/email/handlers/ticket-reopened.handler';
import { NewCommentEvent, StatusChangedEvent, TicketReopenedEvent } from '../../../src/email/domain/events';
import { SendEmailParams } from '../../../src/email/domain/email.service';
import { CustomerNotices, CustomerNoticeChannel } from '../../../src/ticket/domain/customer-notices';
import { TicketCustomerNotice } from '../../../src/ticket/domain/enums/ticket-customer-notice.enum';
import { TicketParticipant } from '../../../src/ticket/domain/entities/ticket-participant';
import { ParticipantRole } from '../../../src/ticket/domain/enums/participant-role.enum';
import { TicketStatus } from '../../../src/ticket/domain/enums/ticket-status.enum';
import { User } from '../../../src/user/domain/entities/user';
import { Workspace } from '../../../src/workspace/domain/entities/workspace';
import { WorkspaceMember } from '../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../src/workspace/domain/enums/workspace-role.enum';
import { WorkspaceLinks } from '../../../src/shared/domain/workspace-links';
import { FakeEventPublisher } from '../../mocks/fake-event-publisher';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';
import { MockAuditLogRepository } from '../../mocks/mock-audit-log.repository';
import { MockMailboxRepository } from '../../mocks/mock-mailbox.repository';
import { MockNotificationPreferenceRepository } from '../../mocks/mock-notification-preference.repository';
import { MockTicketParticipantRepository } from '../../mocks/mock-ticket-participant.repository';
import { MockTicketPortalAccessRepository } from '../../mocks/mock-ticket-portal-access.repository';
import { MockTicketRepository } from '../../mocks/mock-ticket.repository';
import { MockUserRepository } from '../../mocks/mock-user.repository';
import { MockWorkspaceMemberRepository } from '../../mocks/mock-workspace-member.repository';
import { MockWorkspaceRepository } from '../../mocks/mock-workspace.repository';
import { FakeMatrixClient, FakeSecretCipher, MockMatrixBotRepository, MockMatrixDirectRoomRepository, MockMatrixIdentityRepository, MockMatrixTicketThreadRepository } from '../../mocks/mock-matrix';
import { makeTicket } from '../ticket/application/ticket-security-fixtures';

const user = (id: string) => new User({
  id, email: `${id}@example.com`, password: 'x', firstName: id, lastName: '', isActive: true, isSystemAdmin: false,
  isEmailVerified: true, language: 'en', theme: 'system', emailsDisabled: false,
});

const prefs = (userId: string) => new NotificationPreference({
  id: `pref-${userId}`, userId, emailEnabled: true, inAppEnabled: true, matrixEnabled: true,
  emailTicketCreated: true, emailTicketAssigned: true, emailStatusChanged: true, emailCommentCreated: true, emailCsatSurvey: true, emailTransferRequest: true,
  inAppTicketCreated: true, inAppTicketAssigned: true, inAppStatusChanged: true, inAppTicketUnassigned: true, inAppCommentCreated: true, inAppTransferRequest: true,
  bellUnreadOnly: false,
});

/**
 * From what happens on the ticket to the Matrix chats: the handlers that tell its people, and the
 * Matrix module that hears them. Gaby is an agent of Alpha and a customer of Beta, where she opened
 * t-1; Leo is the agent who has it. Both connected their Matrix account, and Beta has its own bot.
 */
async function world() {
  const users = new MockUserRepository();
  const members = new MockWorkspaceMemberRepository();
  const tickets = new MockTicketRepository();
  const workspaces = new MockWorkspaceRepository();
  const participants = new MockTicketParticipantRepository();
  const preferences = new MockNotificationPreferenceRepository();
  const audit = new MockAuditLogRepository();
  const portal = new MockTicketPortalAccessRepository();
  const identities = new MockMatrixIdentityRepository();
  const bots = new MockMatrixBotRepository();
  const events = new FakeEventPublisher();
  const client = new FakeMatrixClient();
  const cipher = new FakeSecretCipher();
  const directRooms = new MockMatrixDirectRoomRepository();
  const emails: SendEmailParams[] = [];

  for (const [id, slug] of [['ws-a', 'alpha'], ['ws-b', 'beta']]) await workspaces.create(new Workspace({ id, name: slug, slug, description: '' }));
  members.seed(new WorkspaceMember({ id: 'm-1', workspaceId: 'ws-a', userId: 'gaby', role: WorkspaceRole.AGENT }));
  members.seed(new WorkspaceMember({ id: 'm-2', workspaceId: 'ws-b', userId: 'gaby', role: WorkspaceRole.USER }));
  members.seed(new WorkspaceMember({ id: 'm-3', workspaceId: 'ws-b', userId: 'leo', role: WorkspaceRole.AGENT }));
  for (const id of ['gaby', 'leo']) {
    users.seed(user(id));
    preferences.seed(prefs(id));
    await identities.save(new MatrixIdentity({
      id: `i-${id}`, userId: id, matrixUserId: `@${id}:example.org`, verifiedAt: new Date('2026-11-01'),
      codeHash: null, codeExpiresAt: null, codeAttempts: 0, codeSentAt: null, codeSends: 0, sendWindowStartedAt: null,
    }));
  }
  await tickets.create(makeTicket({ id: 't-1', workspaceId: 'ws-b', reporterId: 'gaby', assigneeId: 'leo', status: TicketStatus.IN_PROGRESS }));
  await bots.save(new MatrixBot({ id: 'bot', workspaceId: null, homeserverUrl: 'https://m.example.org', userId: '@helpdesk:example.org', deviceId: null, encryptedAccessToken: 'enc:installation' }));
  await bots.save(new MatrixBot({ id: 'beta-bot', workspaceId: 'ws-b', homeserverUrl: 'https://m.beta.test', userId: '@beta:beta.test', deviceId: null, encryptedAccessToken: 'enc:beta' }));

  const ids = new FakeIdGenerator();
  const links = async (_id: string, slug: string) => new WorkspaceLinks('https://app.example', slug, false);
  const any = (value: unknown) => value as any;
  const emailService = { send: async (p: SendEmailParams) => { emails.push(p); return { success: true }; } };
  const notifications = { create: async () => undefined };
  const senders = { findByWorkspaceId: async () => null };
  const attachments = { findByCommentId: async () => [] };
  const statuses = { findById: async () => null };
  const base = [emailService, users, notifications, preferences, ids, new MockMailboxRepository(), tickets, participants, senders, audit, { links }, members, portal].map(any) as [any, any, any, any, any, any, any, any, any, any, any, any, any];
  const onComment = new NewCommentHandler(...base, any(attachments), any(workspaces), any(events));
  const onStatus = new StatusChangedHandler(...base, any(workspaces), any(events), any(statuses));
  const onReopened = new TicketReopenedHandler(...base, any(workspaces), any(events), any(statuses));

  const notify = new NotifyMatrixDirect(
    ids, client, cipher, bots, identities, directRooms, new MockMatrixTicketThreadRepository(), tickets, users, workspaces, members, participants, audit,
    new OpenMatrixDirectRoom(ids, client, cipher, directRooms), links, new MatrixNoticeThrottle(), async () => undefined,
  );
  /** Hands the Matrix module what the handlers asked for; the first line of what each person's chat got. */
  const chats = async () => {
    for (const e of events.events.splice(0)) if (e.event === MATRIX_PERSONAL_NOTICE_EVENT) await notify.execute(e.data as MatrixPersonalNoticeEvent);
    const of = (id: string) => client.sent
      .filter((s) => client.directRooms.some((r) => r.roomId === s.roomId && r.userId === `@${id}:example.org`))
      .map((s) => String(s.content.body).split('\n')[0]);
    return { gaby: of('gaby'), leo: of('leo') };
  };
  const emailed = (id: string) => emails.filter((e) => ([] as string[]).concat(e.to).includes(`${id}@example.com`));

  const about = { ticketId: 't-1', ticketName: 'VPN', workspaceId: 'ws-b', workspaceName: 'beta', workspaceSlug: 'beta' };
  const comment = (extra: Partial<NewCommentEvent> = {}) => onComment.handle({
    ...about, ticketNumber: 'T-1', commentId: 'c-1', authorId: 'leo', authorName: 'Leo', commentContent: '<p>s3cret words</p>', assignees: [], mentionedUserIds: [], ...extra,
  });
  const moved = (extra: Partial<StatusChangedEvent> = {}) => onStatus.handle({
    ...about, oldStatus: TicketStatus.IN_PROGRESS, newStatus: TicketStatus.RESOLVED, oldStatusId: 'a', newStatusId: 'b', changedById: 'leo', ...extra,
  } as StatusChangedEvent);
  const reopened = () => onReopened.handle({
    ...about, oldStatus: TicketStatus.RESOLVED, newStatus: TicketStatus.IN_PROGRESS, oldStatusId: 'a', newStatusId: 'b', reopenedById: 'boss', byRequester: false,
    reason: 'not-fixed', note: 'the team\'s note', previousResolvedById: null, assignees: [], reopenCount: 1,
  } as unknown as TicketReopenedEvent);
  const silence = async (notices: CustomerNotices) => { (await tickets.findById('t-1'))!.customerNotices = notices; };
  return { users, members, tickets, participants, preferences, identities, client, audit, portal, chats, emailed, comment, moved, reopened, silence };
}

describe('A person who is an agent in one workspace and a customer in another', () => {
  it('hears on Matrix of a comment on their ticket, from the customer workspace\'s bot, without their portal link', async () => {
    const w = await world();
    await w.comment();

    expect((await w.chats()).gaby).toEqual(['💬 Leo wrote on TK-000001 · Printer on fire']);
    const [sent] = w.client.sent;
    expect(sent).toMatchObject({ homeserverUrl: 'https://m.beta.test', token: 'beta' });
    expect(sent.content.body).toContain('https://app.example/dashboard/workspaces/beta/tickets/t-1');
    expect(JSON.stringify(sent.content)).not.toContain('s3cret');
    // The email does carry it, to their own inbox; the chat never does
    const access = (await w.portal.findByTicketAndUser('t-1', 'gaby'))!;
    expect(w.emailed('gaby')[0].html).toContain(access.token);
    expect(JSON.stringify(sent.content)).not.toContain(access.token);
    expect(w.audit.entries.find((e) => e.action === 'matrix-notice-sent')).toMatchObject({ workspaceId: 'ws-b', metadata: { kind: 'comment', to: ['gaby@example.com'], bot: '@beta:beta.test' } });
  });

  it('hears the comment, not "you were mentioned", when a reply mentions them', async () => {
    const w = await world();
    await w.comment({ mentionedUserIds: ['gaby'] });
    expect((await w.chats()).gaby).toEqual(['💬 Leo wrote on TK-000001 · Printer on fire']);
  });

  it.each([
    ['its requester', async () => undefined, []],
    ['mentioned in it', async () => undefined, ['gaby']],
    ['following the ticket', async (w: Awaited<ReturnType<typeof world>>) => {
      (await w.tickets.findById('t-1'))!.reporterId = 'someone';
      w.participants.seed(new TicketParticipant({ id: 'p-1', ticketId: 't-1', userId: 'gaby', role: ParticipantRole.FOLLOWER }));
    }, []],
    ['even as a collaborator, mentioned', async (w: Awaited<ReturnType<typeof world>>) => {
      (await w.tickets.findById('t-1'))!.reporterId = 'someone';
      w.participants.seed(new TicketParticipant({ id: 'p-1', ticketId: 't-1', userId: 'gaby', role: ParticipantRole.COLLABORATOR }));
    }, ['gaby']],
  ] as Array<[string, (w: Awaited<ReturnType<typeof world>>) => Promise<undefined>, string[]]>)('never hears of an internal note: %s', async (_part, given, mentionedUserIds) => {
    const w = await world();
    await given(w);
    // Written by an admin, so the agent who has the ticket does hear of it
    await w.comment({ internal: true, authorId: 'boss', authorName: 'Boss', mentionedUserIds });
    const { gaby, leo } = await w.chats();
    expect(gaby).toEqual([]);
    expect(leo).toEqual(['💬 Boss wrote on TK-000001 · Printer on fire']);
    expect(w.emailed('gaby')).toEqual([]);
  });

  it('hears of a status change and of a reopening as by email: no reason, note nor statuses in the second', async () => {
    const w = await world();
    await w.moved();
    await w.reopened();
    const { gaby, leo } = await w.chats();
    expect(gaby).toEqual(['🔄 TK-000001: in progress → resolved · Printer on fire', '🔁 TK-000001 was reopened · Printer on fire']);
    expect(leo).toContain('🔁 TK-000001 reopened: resolved → in progress · Printer on fire');
    expect(JSON.stringify(w.client.sent)).not.toContain('team\'s note');
  });

  it('is not asked to assign a ticket their own answer put to work', async () => {
    const w = await world();
    (await w.tickets.findById('t-1'))!.assignees = [];
    await w.moved({ oldStatus: TicketStatus.WAITING, newStatus: TicketStatus.IN_PROGRESS, changedById: 'gaby' });
    expect((await w.chats()).gaby).toEqual([]);
  });

  it('hears nothing in their chat of what the ticket keeps from its customer in the app, as there', async () => {
    const w = await world();
    await w.silence({ muted: [TicketCustomerNotice.REPLY], mutedChannels: [] });
    await w.comment();
    expect((await w.chats()).gaby).toEqual([]);
    await w.moved();
    expect((await w.chats()).gaby).toHaveLength(1);

    await w.silence({ muted: [], mutedChannels: [CustomerNoticeChannel.IN_APP] });
    await w.moved();
    expect((await w.chats()).gaby).toHaveLength(1);
    // Emails off only: the chat goes on, as the app does
    await w.silence({ muted: [], mutedChannels: [CustomerNoticeChannel.EMAIL] });
    await w.moved();
    expect((await w.chats()).gaby).toHaveLength(2);
  });

  it('hears nothing there with Matrix switched off, or before the account is verified', async () => {
    const off = await world();
    (await off.preferences.findByUserIds(['gaby'])).get('gaby')!.matrixEnabled = false;
    await off.comment();
    expect((await off.chats()).gaby).toEqual([]);

    const unverified = await world();
    (await unverified.identities.findByUserId('gaby'))!.verifiedAt = null;
    await unverified.comment();
    expect((await unverified.chats()).gaby).toEqual([]);
  });

  it('goes on in their chat when the workspace only stopped their emails', async () => {
    const w = await world();
    (await w.members.findByWorkspaceAndUser('ws-b', 'gaby'))!.emailsDisabled = true;
    await w.comment();
    expect(w.emailed('gaby')).toEqual([]);
    expect((await w.chats()).gaby).toHaveLength(1);
  });
});
