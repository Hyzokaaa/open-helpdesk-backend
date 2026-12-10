import { DispatchNotifications } from '../../../src/notification/domain/services/notification-dispatch';
import { AddTeamActor } from '../../../src/notification/domain/services/notification-team-actor-add';
import { NotificationPreference } from '../../../src/notification/domain/entities/notification-preference';
import { Notification } from '../../../src/notification/domain/entities/notification';
import { MATRIX_PERSONAL_NOTICE_EVENT } from '../../../src/notification/domain/matrix-personal-notice';
import { User } from '../../../src/user/domain/entities/user';
import { WorkspaceMember } from '../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../src/workspace/domain/enums/workspace-role.enum';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';
import { FakeEventPublisher } from '../../mocks/fake-event-publisher';
import { MockNotificationPreferenceRepository } from '../../mocks/mock-notification-preference.repository';
import { MockWorkspaceMemberRepository } from '../../mocks/mock-workspace-member.repository';
import { MockUserRepository } from '../../mocks/mock-user.repository';

const user = (id: string, isSystemAdmin = false) => new User({
  id, email: `${id}@acme.test`, password: 'hashed', firstName: id, lastName: 'Test',
  isActive: true, isSystemAdmin, isEmailVerified: true, language: 'en', theme: 'system',
});

const prefs = (userId: string, overrides: Partial<ConstructorParameters<typeof NotificationPreference>[0]> = {}) => new NotificationPreference({
  id: `pref-${userId}`, userId, emailEnabled: true, inAppEnabled: true, matrixEnabled: true,
  emailTicketCreated: true, emailTicketAssigned: true, emailStatusChanged: true, emailCommentCreated: true, emailCsatSurvey: true, emailTransferRequest: true,
  inAppTicketCreated: true, inAppTicketAssigned: true, inAppStatusChanged: true, inAppTicketUnassigned: true, inAppCommentCreated: true, inAppTransferRequest: true,
  bellUnreadOnly: false, ...overrides,
});

describe('Notices of what a person did themselves', () => {
  let preferences: MockNotificationPreferenceRepository;
  let events: FakeEventPublisher;
  let created: Notification[];
  let dispatch: DispatchNotifications;

  const statusChanged = (users: User[], actorId?: string) => dispatch.execute({
    users,
    type: 'status-changed',
    title: 'Printer: Open → Resolved',
    ticketId: 'ticket-1',
    workspaceSlug: 'acme',
    workspaceId: 'ws-acme',
    inAppPrefKey: 'inAppStatusChanged',
    emailPrefKey: 'emailStatusChanged',
    actorId,
    matrix: { prefKey: 'matrixStatusChanged', notice: { kind: 'status-changed', oldStatus: 'open', newStatus: 'resolved' } },
  });

  beforeEach(() => {
    preferences = new MockNotificationPreferenceRepository();
    events = new FakeEventPublisher();
    created = [];
    dispatch = new DispatchNotifications(new FakeIdGenerator(), { create: async (n: Notification) => { created.push(n); } } as never, preferences, events);
  });

  it('reach the actor on every channel by default', async () => {
    preferences.seed(prefs('ana'));
    const { emailRecipients } = await statusChanged([user('ana')], 'ana');

    expect(created.map((n) => n.userId)).toEqual(['ana']);
    expect([...emailRecipients.values()].flat()).toEqual(['ana@acme.test']);
    expect(events.events).toEqual([expect.objectContaining({ event: MATRIX_PERSONAL_NOTICE_EVENT, data: expect.objectContaining({ userIds: ['ana'] }) })]);
  });

  it('reach the actor also when they never saved preferences', async () => {
    const { emailRecipients } = await statusChanged([user('ana')], 'ana');
    expect(created.map((n) => n.userId)).toEqual(['ana']);
    expect([...emailRecipients.values()].flat()).toEqual(['ana@acme.test']);
  });

  it('skip each channel the actor turned off for their own actions, and only for them', async () => {
    preferences.seed(prefs('ana', { emailOwnActions: false, matrixOwnActions: false }));
    preferences.seed(prefs('bob', { emailOwnActions: false, matrixOwnActions: false, inAppOwnActions: false }));
    const { emailRecipients } = await statusChanged([user('ana'), user('bob')], 'ana');

    expect(created.map((n) => n.userId)).toEqual(['ana', 'bob']);
    expect([...emailRecipients.values()].flat()).toEqual(['bob@acme.test']);
    expect(events.events).toEqual([expect.objectContaining({ data: expect.objectContaining({ userIds: ['bob'] }) })]);
  });

  it('still follow the event switch: own actions on does not bring back an event turned off', async () => {
    preferences.seed(prefs('ana', { inAppStatusChanged: false }));
    await statusChanged([user('ana')], 'ana');
    expect(created).toEqual([]);
  });
});

describe('Adding whoever did it to a notice', () => {
  let members: MockWorkspaceMemberRepository;
  let users: MockUserRepository;
  let add: AddTeamActor;

  beforeEach(() => {
    members = new MockWorkspaceMemberRepository();
    users = new MockUserRepository();
    add = new AddTeamActor(members, users);
    members.seed(new WorkspaceMember({ id: 'm-agent', workspaceId: 'ws-acme', userId: 'agent', role: WorkspaceRole.AGENT }));
    members.seed(new WorkspaceMember({ id: 'm-customer', workspaceId: 'ws-acme', userId: 'customer', role: WorkspaceRole.USER }));
    for (const u of [user('agent'), user('customer'), user('root', true), user('stranger'), user('follower')]) users.seed(u);
  });

  const ids = (list: User[]) => list.map((u) => u.getId());

  it('adds a team member who did it, once', async () => {
    expect(ids(await add.execute({ users: [user('follower')], actorId: 'agent', workspaceId: 'ws-acme' }))).toEqual(['follower', 'agent']);
    expect(ids(await add.execute({ users: [user('agent'), user('follower')], actorId: 'agent', workspaceId: 'ws-acme' }))).toEqual(['follower', 'agent']);
  });

  it('adds a system admin from outside the workspace', async () => {
    expect(ids(await add.execute({ users: [], actorId: 'root', workspaceId: 'ws-acme' }))).toEqual(['root']);
  });

  it('leaves out a customer, even one already among the people of the ticket', async () => {
    expect(ids(await add.execute({ users: [user('customer'), user('follower')], actorId: 'customer', workspaceId: 'ws-acme' }))).toEqual(['follower']);
  });

  it('leaves out someone of no workspace role, and changes nothing without an actor', async () => {
    expect(ids(await add.execute({ users: [user('follower')], actorId: 'stranger', workspaceId: 'ws-acme' }))).toEqual(['follower']);
    expect(ids(await add.execute({ users: [user('follower')], actorId: null, workspaceId: 'ws-acme' }))).toEqual(['follower']);
  });
});
