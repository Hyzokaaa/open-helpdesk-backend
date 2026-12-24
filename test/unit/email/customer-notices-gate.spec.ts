import { EVERY_FEATURE, without } from '../../helpers/workspace-features';
import { WorkspaceFeature } from '../../../src/workspace/domain/workspace-features';
import { EmailOptOuts, isCustomerSide, recordOptedOut } from '../../../src/email/domain/services/email-opt-outs';
import { TicketSource } from '../../../src/ticket/domain/enums/ticket-source.enum';
import { DispatchNotifications } from '../../../src/notification/domain/services/notification-dispatch';
import { RecordEmailSend } from '../../../src/audit-log/domain/services/audit-log-record-email-send';
import { CsatSurveyHandler } from '../../../src/email/handlers/csat-survey.handler';
import { StatusChangedEvent } from '../../../src/email/domain/events';
import { TicketCustomerNotice as Notice } from '../../../src/ticket/domain/enums/ticket-customer-notice.enum';
import { CustomerNotices } from '../../../src/ticket/domain/customer-notices';
import { TicketStatus } from '../../../src/ticket/domain/enums/ticket-status.enum';
import { User } from '../../../src/user/domain/entities/user';
import { WorkspaceMember } from '../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../src/workspace/domain/enums/workspace-role.enum';
import { MockWorkspaceMemberRepository } from '../../mocks/mock-workspace-member.repository';
import { MockTicketRepository } from '../../mocks/mock-ticket.repository';
import { MockUserRepository } from '../../mocks/mock-user.repository';
import { MockNotificationPreferenceRepository } from '../../mocks/mock-notification-preference.repository';
import { MockAuditLogRepository } from '../../mocks/mock-audit-log.repository';
import { MockMailboxRepository } from '../../mocks/mock-mailbox.repository';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';
import { makeTicket } from '../ticket/application/ticket-security-fixtures';

const WS = 'ws';
const user = (id: string, extra: Partial<{ emailsDisabled: boolean; isSystemAdmin: boolean }> = {}) => new User({
  id, email: `${id}@example.com`, password: 'x', firstName: id, lastName: '', isActive: true, isSystemAdmin: extra.isSystemAdmin ?? false,
  isEmailVerified: true, language: 'en', theme: 'system', emailsDisabled: extra.emailsDisabled ?? false,
});
const member = (userId: string, role: WorkspaceRole, emailsDisabled = false) => new WorkspaceMember({ id: `m-${userId}`, workspaceId: WS, userId, role, emailsDisabled });
const SET_BY = { by: 'mailbox' as const, label: 'abuse@acme.example', id: 'mb-abuse', at: '2026-11-28T10:15:00.000Z' };

async function world(notices: CustomerNotices) {
  const members = new MockWorkspaceMemberRepository();
  members.seed(member('contact', WorkspaceRole.USER));
  members.seed(member('stopped', WorkspaceRole.USER, true));
  members.seed(member('agent', WorkspaceRole.AGENT));
  members.seed(member('admin', WorkspaceRole.ADMIN));
  const tickets = new MockTicketRepository();
  const ticket = makeTicket({ id: 't-1', workspaceId: WS, reporterId: 'contact' });
  ticket.customerNotices = notices;
  await tickets.create(ticket);
  return { members, tickets, optOuts: new EmailOptOuts(members, null, tickets) };
}

describe('EmailOptOuts: the one gate for customer emails', () => {
  it('knows the customer side: contacts and outsiders, never the team or installation admins', () => {
    expect(isCustomerSide({ role: WorkspaceRole.USER }, { isSystemAdmin: false })).toBe(true);
    expect(isCustomerSide(null, { isSystemAdmin: false })).toBe(true);
    expect(isCustomerSide(null, { isSystemAdmin: true })).toBe(false);
    // An installation admin who is also a contact stays off the customer side
    expect(isCustomerSide({ role: WorkspaceRole.USER }, { isSystemAdmin: true })).toBe(false);
    for (const role of [WorkspaceRole.AGENT, WorkspaceRole.SUPERVISOR, WorkspaceRole.ADMIN]) expect(isCustomerSide({ role }, { isSystemAdmin: false })).toBe(false);
  });

  it.each(Object.values(Notice))('a ticket that mutes %s leaves the customer side out of that email only', async (kind) => {
    const { optOuts } = await world({ muted: [kind], setBy: SET_BY });
    const others = Object.values(Notice).filter((k) => k !== kind);

    expect(await optOuts.allows(WS, user('contact'), 't-1', kind)).toBe(false);
    expect(await optOuts.allows(WS, user('outsider'), 't-1', kind)).toBe(false);
    expect(await optOuts.allows(WS, user('agent'), 't-1', kind)).toBe(true);
    for (const other of others) expect(await optOuts.allows(WS, user('contact'), 't-1', other)).toBe(true);
  });

  it('"all" leaves out every customer email, also kinds the caller did not name, but never the team', async () => {
    const { optOuts } = await world({ muted: 'all', setBy: SET_BY });
    for (const kind of [...Object.values(Notice), undefined]) {
      expect(await optOuts.allows(WS, user('contact'), 't-1', kind)).toBe(false);
      expect(await optOuts.allows(WS, user('admin'), 't-1', kind)).toBe(true);
    }
  });

  it('says why each person is left out: the person first, then the ticket', async () => {
    const { optOuts } = await world({ muted: 'all', setBy: SET_BY });
    const blocks = await optOuts.check(WS, [user('contact'), user('stopped'), user('global', { emailsDisabled: true }), user('agent')], 't-1', Notice.REPLY);

    expect(Object.fromEntries(blocks.reasons)).toEqual({ contact: 'customer-notice-muted', stopped: 'opted-out', global: 'opted-out' });
    expect(blocks.customerNotices).toEqual({ muted: 'all', setBy: SET_BY });
  });

  it('ignores a ticket of another workspace', async () => {
    const { optOuts } = await world({ muted: 'all' });
    expect(await optOuts.allows('ws-other', user('contact'), 't-1', Notice.REPLY)).toBe(true);
  });

  it('turning the kind back on lets the next email through: nothing is remembered elsewhere', async () => {
    const { optOuts, tickets } = await world({ muted: [Notice.STATUS_CHANGED] });
    expect(await optOuts.allows(WS, user('contact'), 't-1', Notice.STATUS_CHANGED)).toBe(false);
    (await tickets.findById('t-1'))!.customerNotices = { muted: [] };
    expect(await optOuts.allows(WS, user('contact'), 't-1', Notice.STATUS_CHANGED)).toBe(true);
  });
});

describe('DispatchNotifications with a customer notice', () => {
  it('keeps muted people apart from opted-out ones, and never counts either as emailed', async () => {
    const { optOuts } = await world({ muted: [Notice.REPLY], setBy: SET_BY });
    const dispatch = new DispatchNotifications(new FakeIdGenerator(), { create: async () => undefined } as never, new MockNotificationPreferenceRepository(), null, optOuts);

    const result = await dispatch.execute({
      users: [user('contact'), user('stopped'), user('agent')], type: 'comment-created', title: 'x', ticketId: 't-1', workspaceSlug: 'acme', workspaceId: WS,
      inAppPrefKey: 'inAppCommentCreated', emailPrefKey: 'emailCommentCreated', customerNotice: Notice.REPLY,
    });

    expect([...result.emailRecipients.values()].flat()).toEqual(['agent@example.com']);
    expect(result.muted.map((u) => u.getId())).toEqual(['contact']);
    expect(result.optedOut.map((u) => u.getId())).toEqual(['stopped']);
    expect(result.mutedNotice).toEqual({ notice: Notice.REPLY, setBy: SET_BY });
    expect([...result.notified.email]).toEqual(['agent']);
  });
});

describe('Recording an email not sent because of customerNotices', () => {
  it('uses its own reason, at INFO, with the kind, the ticket and who muted it', async () => {
    const audit = new MockAuditLogRepository();
    await recordOptedOut(new RecordEmailSend(new FakeIdGenerator(), audit), [user('contact')], {
      type: 'status-change', workspaceId: WS, ticketId: 't-1', ticketName: 'Printer', muted: { notice: Notice.STATUS_CHANGED, setBy: SET_BY },
    });
    const [entry] = audit.entries;
    expect(entry.level).toBe('info');
    expect(entry.category).toBe('email');
    expect(entry.metadata).toMatchObject({ reason: 'customer-notice-muted', notice: 'status-changed', ticketId: 't-1', setBy: SET_BY, to: ['contact@example.com'] });
  });

  it('keeps recipient-opted-out for a person who must not be emailed', async () => {
    const audit = new MockAuditLogRepository();
    await recordOptedOut(new RecordEmailSend(new FakeIdGenerator(), audit), [user('stopped')], { type: 'confirmation', workspaceId: WS, ticketId: 't-1', ticketName: 'Printer' });
    expect(audit.entries[0].metadata).toMatchObject({ reason: 'recipient-opted-out' });
    expect(audit.entries[0].metadata).not.toHaveProperty('notice');
  });
});

describe('Satisfaction survey: only to customers, and only when the ticket does not mute it', () => {
  const event: StatusChangedEvent = {
    ticketId: 't-1', ticketName: 'Printer', oldStatus: 'in-progress', newStatus: TicketStatus.RESOLVED, oldStatusId: 'a', newStatusId: 'b',
    changedById: 'agent', workspaceId: WS, workspaceName: 'Acme', workspaceSlug: 'acme',
  };

  async function surveys(reporter: { id: string; role: WorkspaceRole | null }, notices: CustomerNotices, on: { assigneeId?: string; source?: TicketSource; features?: typeof EVERY_FEATURE } = {}) {
    const members = new MockWorkspaceMemberRepository();
    if (reporter.role) members.seed(member(reporter.id, reporter.role));
    const users = new MockUserRepository();
    users.seed(user(reporter.id));
    const tickets = new MockTicketRepository();
    const ticket = makeTicket({ id: 't-1', workspaceId: WS, reporterId: reporter.id, status: TicketStatus.RESOLVED, assigneeId: on.assigneeId ?? null });
    ticket.customerNotices = notices;
    if (on.source) ticket.source = on.source;
    await tickets.create(ticket);
    const created: unknown[] = [];
    const csat = { findByTicketId: async () => null, create: async (r: unknown) => { created.push(r); } };
    const sent: unknown[] = [];
    const emailService = { send: async (p: unknown) => { sent.push(p); return { success: true }; } };
    const audit = new MockAuditLogRepository();
    const handler = new CsatSurveyHandler(
      emailService as any, on.features ?? EVERY_FEATURE, users as any, tickets as any, csat as any, new MockNotificationPreferenceRepository() as any, new FakeIdGenerator() as any,
      { get: (_k: string, fallback: string) => fallback } as any, audit as any, members as any, new MockMailboxRepository() as any,
      { findByWorkspaceId: async () => null } as any, { findById: async () => ({}) } as any,
    );
    await handler.handle(event);
    return { created, sent, audit };
  }

  it('creates and sends none in a workspace without surveys, and does with them', async () => {
    const contact = { id: 'contact', role: WorkspaceRole.USER };
    const off = await surveys(contact, { muted: [] }, { features: without(WorkspaceFeature.SURVEYS) });
    expect([off.created, off.sent]).toEqual([[], []]);
    const on = await surveys(contact, { muted: [] }, { features: without(WorkspaceFeature.SLA) });
    expect([on.created.length, on.sent.length]).toEqual([1, 1]);
  });

  it('asks a contact who opened the ticket', async () => {
    const { created, sent } = await surveys({ id: 'contact', role: WorkspaceRole.USER }, { muted: [] });
    expect(created).toHaveLength(1);
    expect(sent).toHaveLength(1);
  });

  it.each([WorkspaceRole.AGENT, WorkspaceRole.SUPERVISOR, WorkspaceRole.ADMIN])('asks someone of the team who asked for it, as anyone who asks (%s)', async (role) => {
    const { created, sent } = await surveys({ id: 'teammate', role }, { muted: [] }, { assigneeId: 'someone-else' });
    expect(created).toHaveLength(1);
    expect(sent).toHaveLength(1);
  });

  it('never asks a requester who had it assigned: they would rate themselves', async () => {
    const { created, sent, audit } = await surveys({ id: 'teammate', role: WorkspaceRole.AGENT }, { muted: [] }, { assigneeId: 'teammate' });
    expect(created).toHaveLength(0);
    expect(sent).toHaveLength(0);
    expect(audit.entries).toHaveLength(0);
  });

  it('never asks the key creator of a ticket opened through the API without naming a customer', async () => {
    const { created, sent } = await surveys({ id: 'teammate', role: WorkspaceRole.ADMIN }, { muted: [] }, { source: TicketSource.API });
    expect(created).toHaveLength(0);
    expect(sent).toHaveLength(0);
  });

  it('never asks someone who is not a member of the workspace', async () => {
    const { sent } = await surveys({ id: 'outsider', role: null }, { muted: [] });
    expect(sent).toHaveLength(0);
  });

  it.each<CustomerNotices>([{ muted: [Notice.SATISFACTION_SURVEY], setBy: SET_BY }, { muted: 'all', setBy: SET_BY }])(
    'leaves out a contact whose ticket mutes the survey, creates no survey and records why (%p)',
    async (notices) => {
      const { created, sent, audit } = await surveys({ id: 'contact', role: WorkspaceRole.USER }, notices);
      expect(created).toHaveLength(0);
      expect(sent).toHaveLength(0);
      expect(audit.entries[0].metadata).toMatchObject({ type: 'csat-survey', reason: 'customer-notice-muted', notice: 'satisfaction-survey', setBy: SET_BY });
    },
  );
});
