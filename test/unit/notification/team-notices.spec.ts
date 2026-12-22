import { DispatchNotifications } from '../../../src/notification/domain/services/notification-dispatch';
import { TicketNoticeSilence } from '../../../src/notification/domain/services/notification-ticket-silence';
import { NotificationPreference } from '../../../src/notification/domain/entities/notification-preference';
import { Notification } from '../../../src/notification/domain/entities/notification';
import { MATRIX_PERSONAL_NOTICE_EVENT } from '../../../src/notification/domain/matrix-personal-notice';
import { TeamNotices, cleanTeamNotices, isTeamNoticeMuted, joinTeamNotices, newTicketNoticeOff, parseTeamNotices } from '../../../src/ticket/domain/team-notices';
import { CustomerNotices, isCustomerNoticeMuted, CustomerNoticeChannel, stopsEveryEmail } from '../../../src/ticket/domain/customer-notices';
import { TicketCustomerNotice } from '../../../src/ticket/domain/enums/ticket-customer-notice.enum';
import { TeamNoticeChannel as Way, TicketTeamNotice as Kind } from '../../../src/ticket/domain/enums/ticket-team-notice.enum';
import { SetTicketTeamNotices } from '../../../src/ticket/domain/services/ticket-set-team-notices';
import { teamNoticesOnArrival } from '../../../src/email-inbound/domain/team-notices-on-arrival';
import { User } from '../../../src/user/domain/entities/user';
import { WorkspaceMember } from '../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../src/workspace/domain/enums/workspace-role.enum';
import { DomainValidationError } from '../../../src/shared/domain/errors';
import { MockWorkspaceMemberRepository } from '../../mocks/mock-workspace-member.repository';
import { MockTicketRepository } from '../../mocks/mock-ticket.repository';
import { MockNotificationPreferenceRepository } from '../../mocks/mock-notification-preference.repository';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';
import { FakeEventPublisher } from '../../mocks/fake-event-publisher';
import { makeTicket } from '../ticket/application/ticket-security-fixtures';

const WS = 'ws';
const RULE = { by: 'rule' as const, label: 'Backups', id: 'r-1', at: '2026-12-10T10:00:00.000Z' };
const user = (id: string) => new User({
  id, email: `${id}@example.com`, password: 'x', firstName: id, lastName: '', isActive: true, isSystemAdmin: false,
  isEmailVerified: true, language: 'en', theme: 'system',
});
const prefs = (userId: string) => new NotificationPreference({
  id: `pref-${userId}`, userId, emailEnabled: true, inAppEnabled: true, matrixEnabled: true,
  emailTicketCreated: true, emailTicketAssigned: true, emailStatusChanged: true, emailCommentCreated: true, emailCsatSurvey: true, emailTransferRequest: true,
  inAppTicketCreated: true, inAppTicketAssigned: true, inAppStatusChanged: true, inAppTicketUnassigned: true, inAppCommentCreated: true, inAppTransferRequest: true,
  matrixTicketCreated: true, matrixCommentCreated: true,
  bellUnreadOnly: false,
});

describe('Team notices: what a ticket turns off for its team', () => {
  it('turns a notice off when its event is off or its way is, and nothing without a choice', () => {
    const notices: TeamNotices = { muted: [Kind.CREATED, Kind.MENTION], mutedChannels: [Way.EMAIL], setBy: RULE };
    expect(isTeamNoticeMuted(notices, Way.IN_APP, Kind.CREATED)).toBe(true);
    expect(isTeamNoticeMuted(notices, Way.IN_APP, Kind.MENTION)).toBe(true);
    expect(isTeamNoticeMuted(notices, Way.IN_APP, Kind.CUSTOMER_REPLY)).toBe(false);
    // The way is off for every event
    expect(isTeamNoticeMuted(notices, Way.EMAIL, Kind.CUSTOMER_REPLY)).toBe(true);
    for (const kind of Object.values(Kind)) expect(isTeamNoticeMuted({ muted: 'all', mutedChannels: [] }, Way.ROOMS, kind)).toBe(true);
    expect(isTeamNoticeMuted(null, Way.EMAIL, Kind.CREATED)).toBe(false);
  });

  it('takes events and ways as asked for, every way off being nothing at all, and refuses unknown ones', () => {
    expect(parseTeamNotices(['mention', 'created', 'created'], ['matrix', 'inApp'])).toEqual({ muted: ['created', 'mention'], mutedChannels: ['inApp', 'matrix'] });
    expect(parseTeamNotices(['created'], ['rooms', 'matrix', 'email', 'inApp'])).toEqual({ muted: 'all', mutedChannels: [] });
    expect(parseTeamNotices('all', ['email'])).toEqual({ muted: 'all', mutedChannels: [] });
    expect(parseTeamNotices([], undefined)).toEqual({ muted: [], mutedChannels: [] });
    expect(() => parseTeamNotices(['paged'], [])).toThrow(DomainValidationError);
    expect(() => parseTeamNotices([], ['sms'])).toThrow(DomainValidationError);
    expect(() => parseTeamNotices('some', [])).toThrow(DomainValidationError);
  });

  it('adds two of them up, and reads whatever was stored as a valid value, never throwing', () => {
    expect(joinTeamNotices({ muted: [Kind.CREATED], mutedChannels: [Way.EMAIL] }, { muted: [Kind.MENTION], mutedChannels: [Way.ROOMS] }))
      .toEqual({ muted: ['created', 'mention'], mutedChannels: ['email', 'rooms'] });
    expect(joinTeamNotices({ muted: 'all', mutedChannels: [] }, { muted: [], mutedChannels: [Way.EMAIL] })).toEqual({ muted: 'all', mutedChannels: [] });
    expect(cleanTeamNotices(null)).toEqual({ muted: [], mutedChannels: [] });
    expect(cleanTeamNotices({ muted: ['created', 'fax'], mutedChannels: ['email', 'sms'], until: 'later', setBy: { by: 'robot' } })).toEqual({ muted: ['created'], mutedChannels: ['email'] });
  });

  it('comes from the rules on arrival, and a ticket resolved quietly misses only its "new ticket" notice', () => {
    const now = new Date(RULE.at);
    expect(teamNoticesOnArrival({ now })).toEqual({ muted: [], mutedChannels: [] });
    expect(teamNoticesOnArrival({ silence: { id: 'r-1', name: 'Backups', muted: [Kind.CUSTOMER_REPLY], mutedChannels: [Way.EMAIL] }, now }))
      .toEqual({ muted: ['customer-reply'], mutedChannels: ['email'], setBy: RULE });
    const quietly = teamNoticesOnArrival({ resolvedQuietly: { id: 'r-2', name: 'Done' }, now });
    expect(quietly).toEqual({ muted: ['created'], mutedChannels: [], setBy: { ...RULE, label: 'Done', id: 'r-2' } });
    expect(newTicketNoticeOff(quietly)).toBe(true);
    // Both: what the rule's notifications turned off, and the new ticket notice
    expect(teamNoticesOnArrival({ silence: { id: 'r-1', name: 'Backups', muted: [Kind.CUSTOMER_REPLY], mutedChannels: [] }, resolvedQuietly: { id: 'r-2', name: 'Done' }, now }))
      .toEqual({ muted: ['created', 'customer-reply'], mutedChannels: [], setBy: RULE });
  });
});

describe('Customer notices with ways', () => {
  it('mutes only emails while no ways were written, as before the ways existed', () => {
    const old: CustomerNotices = { muted: 'all' };
    expect(isCustomerNoticeMuted(old, TicketCustomerNotice.REPLY)).toBe(true);
    expect(isCustomerNoticeMuted(old, TicketCustomerNotice.REPLY, CustomerNoticeChannel.IN_APP)).toBe(false);
  });

  it('with ways, mutes a kind everywhere and a way for every kind', () => {
    const notices: CustomerNotices = { muted: [TicketCustomerNotice.RECEIVED], mutedChannels: [CustomerNoticeChannel.EMAIL] };
    expect(isCustomerNoticeMuted(notices, TicketCustomerNotice.REPLY)).toBe(true);
    expect(isCustomerNoticeMuted(notices, TicketCustomerNotice.REPLY, CustomerNoticeChannel.IN_APP)).toBe(false);
    expect(isCustomerNoticeMuted(notices, TicketCustomerNotice.RECEIVED, CustomerNoticeChannel.IN_APP)).toBe(true);
    expect(stopsEveryEmail(notices)).toBe(true);
    expect(isCustomerNoticeMuted({ muted: 'all', mutedChannels: [] }, TicketCustomerNotice.REPLY, CustomerNoticeChannel.IN_APP)).toBe(true);
    expect(stopsEveryEmail({ muted: [TicketCustomerNotice.RECEIVED], mutedChannels: [] })).toBe(false);
  });
});

describe('Dispatching a notice of a ticket that turns something off', () => {
  let tickets: MockTicketRepository;
  let created: Notification[];
  let events: FakeEventPublisher;
  let dispatch: DispatchNotifications;

  const told = async (kind: Kind | undefined, customerNotice?: TicketCustomerNotice) => {
    created.length = 0;
    events.events.length = 0;
    const { emailRecipients } = await dispatch.execute({
      users: [user('agent'), user('contact')],
      type: 'ticket-created',
      title: 'New: Backup failed',
      ticketId: 't-1',
      workspaceSlug: 'acme',
      workspaceId: WS,
      inAppPrefKey: 'inAppTicketCreated',
      emailPrefKey: 'emailTicketCreated',
      matrix: { prefKey: 'matrixTicketCreated', notice: { kind: 'ticket-created' } },
      teamNotice: kind,
      customerNotice,
    });
    return {
      inApp: created.map((n) => n.userId).sort(),
      email: [...emailRecipients.values()].flat().sort(),
      matrix: events.events.filter((e) => e.event === MATRIX_PERSONAL_NOTICE_EVENT).flatMap((e) => (e.data as { userIds: string[] }).userIds),
    };
  };

  async function given(notices: TeamNotices, customerNotices?: CustomerNotices) {
    let ticket = await tickets.findById('t-1');
    if (!ticket) {
      ticket = makeTicket({ id: 't-1', workspaceId: WS, reporterId: 'contact' });
      await tickets.create(ticket);
    }
    ticket.teamNotices = notices;
    if (customerNotices) ticket.customerNotices = customerNotices;
  }

  beforeEach(() => {
    const members = new MockWorkspaceMemberRepository();
    members.seed(new WorkspaceMember({ id: 'm-agent', workspaceId: WS, userId: 'agent', role: WorkspaceRole.AGENT }));
    members.seed(new WorkspaceMember({ id: 'm-contact', workspaceId: WS, userId: 'contact', role: WorkspaceRole.USER }));
    const preferences = new MockNotificationPreferenceRepository();
    preferences.seed(prefs('agent'));
    preferences.seed(prefs('contact'));
    tickets = new MockTicketRepository();
    created = [];
    events = new FakeEventPublisher();
    dispatch = new DispatchNotifications(
      new FakeIdGenerator(), { create: async (n: Notification) => { created.push(n); } } as never, preferences, events, null,
      new TicketNoticeSilence(tickets, members),
    );
  });

  it('leaves the team out on the ways that are off and never the customer side', async () => {
    await given({ muted: [], mutedChannels: [Way.EMAIL, Way.CHAT], setBy: RULE });
    expect(await told(Kind.CREATED)).toEqual({ inApp: ['agent', 'contact'], email: ['contact@example.com'], matrix: ['contact'] });
  });

  it('leaves the team out of an event that is off on every way, and tells it of the others', async () => {
    await given({ muted: [Kind.CREATED, Kind.ASSIGNMENT], mutedChannels: [], setBy: RULE });
    expect(await told(Kind.CREATED)).toEqual({ inApp: ['contact'], email: ['contact@example.com'], matrix: ['contact'] });
    expect((await told(Kind.ASSIGNMENT)).inApp).toEqual(['contact']);
    expect((await told(Kind.CUSTOMER_REPLY)).inApp).toEqual(['agent', 'contact']);
  });

  it('tells the team of nothing when everything is off, a mention and an assignment included', async () => {
    await given({ muted: 'all', mutedChannels: [], setBy: RULE });
    for (const kind of Object.values(Kind)) expect((await told(kind)).inApp).toEqual(['contact']);
  });

  it('always lets through a notice that names no event: what a rule asked for by name', async () => {
    await given({ muted: 'all', mutedChannels: [], setBy: RULE });
    expect((await told(undefined)).inApp).toEqual(['agent', 'contact']);
  });

  it('keeps the customer side out of the app only when the ticket says so with its ways', async () => {
    // Emails only, as before the ways existed
    await given({ muted: [], mutedChannels: [] }, { muted: 'all' });
    expect((await told(Kind.CUSTOMER_REPLY, TicketCustomerNotice.REPLY)).inApp).toEqual(['agent', 'contact']);
    await given({ muted: [], mutedChannels: [] }, { muted: [TicketCustomerNotice.REPLY], mutedChannels: [] });
    expect((await told(Kind.TEAM_COMMENT, TicketCustomerNotice.REPLY)).inApp).toEqual(['agent']);
    expect((await told(Kind.STATUS_CHANGED, TicketCustomerNotice.STATUS_CHANGED)).inApp).toEqual(['agent', 'contact']);
    await given({ muted: [], mutedChannels: [] }, { muted: [], mutedChannels: [CustomerNoticeChannel.IN_APP] });
    expect((await told(Kind.STATUS_CHANGED, TicketCustomerNotice.STATUS_CHANGED)).inApp).toEqual(['agent']);
  });

  it('keeps an agent who asked for the ticket out of the app and their chat when its customer side is kept out of the app', async () => {
    await given({ muted: [], mutedChannels: [] }, { muted: [], mutedChannels: [CustomerNoticeChannel.IN_APP] });
    (await tickets.findById('t-1'))!.reporterId = 'agent';
    const told2 = await told(Kind.STATUS_CHANGED, TicketCustomerNotice.STATUS_CHANGED);
    expect(told2.inApp).not.toContain('agent');
    expect(told2.matrix).not.toContain('agent');
  });
});

describe('Changing what a ticket tells its team', () => {
  const NOW = new Date('2026-12-11T09:00:00.000Z');

  it('lets an agent turn everything back on, or choose events and ways by hand, recording that it was them', async () => {
    const tickets = new MockTicketRepository();
    const ticket = makeTicket({ id: 't-1', workspaceId: WS, reporterId: 'contact' });
    ticket.teamNotices = { muted: 'all', mutedChannels: [], setBy: RULE };
    await tickets.create(ticket);
    const stored = async () => (await tickets.findById('t-1'))!.teamNotices;
    const set = new SetTicketTeamNotices(tickets);

    const on = await set.execute({ ticketId: 't-1', workspaceId: WS, muted: [], by: { userId: 'ana', name: 'Ana' }, now: NOW });
    expect(on.before).toMatchObject({ muted: 'all', setBy: RULE });
    expect(await stored()).toEqual({ muted: [], mutedChannels: [], setBy: { by: 'agent', label: 'Ana', id: 'ana', at: NOW.toISOString() } });

    await set.execute({ ticketId: 't-1', workspaceId: WS, muted: ['mention'], mutedChannels: ['email'], by: { userId: 'ana', name: 'Ana' }, now: NOW });
    expect(await stored()).toMatchObject({ muted: ['mention'], mutedChannels: ['email'] });
    await expect(set.execute({ ticketId: 't-1', workspaceId: WS, muted: ['pager'], by: { userId: 'ana', name: 'Ana' } })).rejects.toThrow(DomainValidationError);
    await expect(set.execute({ ticketId: 't-1', workspaceId: 'other', muted: [], by: { userId: 'ana', name: 'Ana' } })).rejects.toThrow();
  });
});
