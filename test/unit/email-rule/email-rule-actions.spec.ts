import { EmailRule, RuleAction } from '../../../src/email-rule/domain/entities/email-rule';
import { EmailRuleRepository } from '../../../src/email-rule/domain/repositories/email-rule.repository';
import { EvaluateEmailRules, EmailRuleResult } from '../../../src/email-rule/domain/services/email-rule-evaluate';
import { cleanActions, parseNotifyTargets } from '../../../src/email-rule/domain/email-rule-actions';
import { ruleCustomFieldValue } from '../../../src/email-rule/domain/email-rule-custom-field-value';
import { EmailRuleActionType as Act } from '../../../src/email-rule/domain/enums/email-rule-action-type.enum';
import { CustomFieldType } from '../../../src/custom-field/domain/enums/custom-field-type.enum';
import { CustomFieldDefinition } from '../../../src/custom-field/domain/entities/custom-field-definition';
import { DomainValidationError } from '../../../src/shared/domain/errors';
import { TicketStatus } from '../../../src/ticket/domain/enums/ticket-status.enum';
import { TicketPriority } from '../../../src/ticket/domain/enums/ticket-priority.enum';
import { TicketDiscardReason } from '../../../src/ticket/domain/enums/ticket-discard-reason.enum';
import { CreateTicket } from '../../../src/ticket/domain/services/ticket-create';
import { EnsureTicketPortalAccess } from '../../../src/ticket/domain/services/ticket-portal-access-ensure';
import { WorkspaceMember } from '../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../src/workspace/domain/enums/workspace-role.enum';
import { User } from '../../../src/user/domain/entities/user';
import { DepartmentMember } from '../../../src/department/domain/entities/department-member';
import { Project } from '../../../src/project/domain/entities/project';
import { EmailOptOuts } from '../../../src/email/domain/services/email-opt-outs';
import { ApplyEmailRuleEffects } from '../../../src/email-inbound/domain/services/email-rule-effects-apply';
import { SendNoticeProps } from '../../../src/notification/domain/services/notice-send';
import { MockWorkspaceMemberRepository } from '../../mocks/mock-workspace-member.repository';
import { MockUserRepository } from '../../mocks/mock-user.repository';
import { MockTicketRepository } from '../../mocks/mock-ticket.repository';
import { MockDepartmentMemberRepository } from '../../mocks/mock-department.repository';
import { MockProjectRepository } from '../../mocks/mock-project.repository';
import { MockTicketParticipantRepository } from '../../mocks/mock-ticket-participant.repository';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';
import { TicketWorld, WS_A, makeTicket } from '../ticket/application/ticket-security-fixtures';

class InMemoryRules implements EmailRuleRepository {
  rules: EmailRule[] = [];
  async create(rule: EmailRule) { this.rules.push(rule); }
  async update() { /* shared objects */ }
  async delete(id: string) { this.rules = this.rules.filter((r) => r.getId() !== id); }
  async findById(id: string) { return this.rules.find((r) => r.getId() === id) ?? null; }
  async findByWorkspaceId(workspaceId: string) { return this.rules.filter((r) => r.workspaceId === workspaceId); }
}

let position = 0;
const rule = (name: string, actions: RuleAction[]) => new EmailRule({
  id: name, workspaceId: 'ws', name, position: position++, isActive: true, stopProcessing: false, mailboxIds: [], conditions: [], actions,
});
const email = { fromAddress: 'noreply@contoso.example', subject: 'Disk full', toAddresses: ['support@acme-support.example'] };
const evaluate = async (...rules: EmailRule[]) => {
  const repo = new InMemoryRules();
  repo.rules = rules;
  return new EvaluateEmailRules(repo).execute(email, 'ws', 'mb');
};

const user = (id: string, extra: Partial<{ emailsDisabled: boolean; isSystemAdmin: boolean }> = {}) => new User({
  id, email: `${id}@example.com`, password: 'x', firstName: id, lastName: '', isActive: true, isSystemAdmin: extra.isSystemAdmin ?? false,
  isEmailVerified: true, language: 'en', theme: 'system', emailsDisabled: extra.emailsDisabled ?? false,
});
const member = (userId: string, role: WorkspaceRole, emailsDisabled = false, workspaceId = 'ws') =>
  new WorkspaceMember({ id: `m-${userId}`, workspaceId, userId, role, emailsDisabled });

describe('New email rule actions: what is saved', () => {
  it('gives do-not-email the narrow scope by default and refuses anything else', () => {
    expect(cleanActions([{ type: Act.DO_NOT_EMAIL }])).toEqual([{ type: Act.DO_NOT_EMAIL, value: 'ticket' }]);
    expect(cleanActions([{ type: Act.DO_NOT_EMAIL, value: 'sender' }])).toEqual([{ type: Act.DO_NOT_EMAIL, value: 'sender' }]);
    expect(() => cleanActions([{ type: Act.DO_NOT_EMAIL, value: 'everyone' }])).toThrow(DomainValidationError);
  });

  it('keeps "counts in the reports" on a status action only when it is asked for', () => {
    expect(cleanActions([{ type: Act.SET_STATUS, value: 's1', countInMetrics: true }])).toEqual([{ type: Act.SET_STATUS, value: 's1', countInMetrics: true }]);
    expect(cleanActions([{ type: Act.SET_STATUS, value: 's1', notifyTeam: true }])).toEqual([{ type: Act.SET_STATUS, value: 's1', notifyTeam: true }]);
    expect(cleanActions([{ type: Act.SET_STATUS, value: 's1', countInMetrics: 'yes' }])).toEqual([{ type: Act.SET_STATUS, value: 's1' }]);
    expect(cleanActions([{ type: Act.SET_PRIORITY, value: 'low', countInMetrics: true }])).toEqual([{ type: Act.SET_PRIORITY, value: 'low' }]);
  });

  it('keeps the field of a custom field action and needs it', () => {
    expect(cleanActions([{ type: Act.SET_CUSTOM_FIELD, fieldId: ' f1 ', value: ' 3 ' }])).toEqual([{ type: Act.SET_CUSTOM_FIELD, fieldId: 'f1', value: '3' }]);
    expect(() => cleanActions([{ type: Act.SET_CUSTOM_FIELD, value: '3' }])).toThrow(DomainValidationError);
  });

  it('needs the text of a comment action, within its limit', () => {
    expect(cleanActions([{ type: Act.ADD_COMMENT, value: '  No action required.  ' }])).toEqual([{ type: Act.ADD_COMMENT, value: 'No action required.' }]);
    expect(() => cleanActions([{ type: Act.ADD_COMMENT, value: '   ' }])).toThrow(DomainValidationError);
    expect(() => cleanActions([{ type: Act.ADD_COMMENT, value: 'x'.repeat(5001) }])).toThrow(DomainValidationError);
  });

  it('needs somebody to notify, and reads the targets back', () => {
    expect(() => cleanActions([{ type: Act.NOTIFY, value: 'nobody' }])).toThrow(DomainValidationError);
    expect(parseNotifyTargets('user:u1, department:d1,user:u1,team:t1')).toEqual({ userIds: ['u1'], departmentIds: ['d1'] });
  });

  it('reads a custom field value as the field wants it', () => {
    const field = (type: CustomFieldType, options: string[] | null = null) => ({ type, options });
    expect(ruleCustomFieldValue(field(CustomFieldType.NUMBER), '4.5')).toBe(4.5);
    expect(ruleCustomFieldValue(field(CustomFieldType.NUMBER), 'four')).toBeNull();
    expect(ruleCustomFieldValue(field(CustomFieldType.CHECKBOX), 'true')).toBe(true);
    expect(ruleCustomFieldValue(field(CustomFieldType.DATE), '2026-11-28')).toBe('2026-11-28');
    expect(ruleCustomFieldValue(field(CustomFieldType.DATE), '28/11/2026')).toBeNull();
    expect(ruleCustomFieldValue(field(CustomFieldType.SELECT, ['Low', 'High']), 'High')).toBe('High');
    expect(ruleCustomFieldValue(field(CustomFieldType.SELECT, ['Low', 'High']), 'Gone')).toBeNull();
    expect(ruleCustomFieldValue(field(CustomFieldType.MULTI_SELECT, ['A', 'B', 'C']), 'A, C, A')).toEqual(['A', 'C']);
    expect(ruleCustomFieldValue(field(CustomFieldType.TEXT), '  Monitoring ')).toBe('Monitoring');
  });
});

describe('New email rule actions: running every matching rule', () => {
  it('overwrites status, project and each custom field with the later rule; adds up followers and people to tell', async () => {
    const result = await evaluate(
      rule('First', [
        { type: Act.SET_STATUS, value: 's1' }, { type: Act.SET_PROJECT, value: 'p1' },
        { type: Act.SET_CUSTOM_FIELD, fieldId: 'origin', value: 'Mail' }, { type: Act.SET_CUSTOM_FIELD, fieldId: 'level', value: '1' },
        { type: Act.ADD_PARTICIPANTS, value: 'a,b' }, { type: Act.NOTIFY, value: 'user:u1,department:d1' },
      ]),
      rule('Second', [
        { type: Act.SET_STATUS, value: 's2' }, { type: Act.SET_CUSTOM_FIELD, fieldId: 'level', value: '2' },
        { type: Act.ADD_PARTICIPANTS, value: 'b,c' }, { type: Act.NOTIFY, value: 'user:u2' },
      ]),
    );
    expect(result.statusId).toBe('s2');
    expect(result.statusRule).toEqual({ id: 'Second', name: 'Second' });
    expect(result.projectId).toBe('p1');
    expect(result.customFields).toEqual({ origin: 'Mail', level: '2' });
    expect(result.participantIds).toEqual(['a', 'b', 'c']);
    expect(result.notify).toEqual({ userIds: ['u1', 'u2'], departmentIds: ['d1'], rules: [{ id: 'First', name: 'First' }, { id: 'Second', name: 'Second' }] });
  });

  it('says whether a ticket it resolves still counts in the reports', async () => {
    const quiet = await evaluate(rule('3CX', [{ type: Act.SET_STATUS, value: 's-done' }]));
    expect(quiet.statusId).toBe('s-done');
    expect(quiet.statusCountsInMetrics).toBe(false);
    const counted = await evaluate(rule('3CX', [{ type: Act.SET_STATUS, value: 's-done', countInMetrics: true }]));
    expect(counted.statusCountsInMetrics).toBe(true);
    expect(quiet.statusNotifiesTeam).toBe(false);
    expect((await evaluate(rule('3CX', [{ type: Act.SET_STATUS, value: 's-done', notifyTeam: true }]))).statusNotifiesTeam).toBe(true);
  });

  it('collects the automatic messages of every matching rule, in order', async () => {
    const result = await evaluate(
      rule('3CX', [{ type: Act.ADD_COMMENT, value: 'No action required.' }]),
      rule('Backups', [{ type: Act.ADD_COMMENT, value: 'Backup noted.' }]),
    );
    expect(result.comments).toEqual([
      { text: 'No action required.', rule: { id: '3CX', name: '3CX' } },
      { text: 'Backup noted.', rule: { id: 'Backups', name: 'Backups' } },
    ]);
  });

  it('stops the ticket emails with either scope, and the sender only with "sender"', async () => {
    const ticketOnly = await evaluate(rule('Abuse', [{ type: Act.DO_NOT_EMAIL, value: 'ticket' }]));
    expect(ticketOnly.doNotEmail).toEqual({ id: 'Abuse', name: 'Abuse' });
    expect(ticketOnly.doNotEmailSender).toBeUndefined();
    const sender = await evaluate(rule('Robots', [{ type: Act.DO_NOT_EMAIL, value: 'sender' }]));
    expect(sender.doNotEmailSender).toEqual({ id: 'Robots', name: 'Robots' });
  });
});

describe('A ticket born from rules: status and assignee fit like an assignment', () => {
  let w: TicketWorld;
  const create = (extra: Record<string, unknown>) => new CreateTicket(w.ids, w.tickets, new EnsureTicketPortalAccess(w.ids, w.portalAccesses), w.statuses())
    .execute({ name: 'T', description: '', priority: TicketPriority.LOW, categoryId: 'c', workspaceId: WS_A, reporterId: 'r', tagIds: [], ...extra });
  const statusId = async (behaviour: TicketStatus) => (await w.statuses().defaultFor(WS_A, behaviour)).getId();

  beforeEach(() => { w = new TicketWorld(); });

  it('waits in the queue when a work status has nobody to do it, and says which status it was', async () => {
    const { ticket, unassignedWork } = await create({ statusId: await statusId(TicketStatus.IN_PROGRESS) });
    expect(ticket.status).toBe(TicketStatus.OPEN);
    expect(unassignedWork?.getId()).toBe(await statusId(TicketStatus.IN_PROGRESS));
  });

  it('becomes Pending when assigned with no status asked, as a manual assignment does', async () => {
    const { ticket, unassignedWork } = await create({ assigneeId: 'agent-a' });
    expect(ticket.status).toBe(TicketStatus.PENDING);
    expect(ticket.assigneeId).toBe('agent-a');
    expect(unassignedWork).toBeUndefined();
  });

  it('takes a work status with its assignee, and a waiting one stops the SLA clock', async () => {
    const { ticket } = await create({ assigneeId: 'agent-a', statusId: await statusId(TicketStatus.WAITING) });
    expect(ticket.status).toBe(TicketStatus.WAITING);
    expect(ticket.slaPausedAt).toBeInstanceOf(Date);
  });

  it('is discarded with the rule as the reason', async () => {
    const discarded = await create({ statusId: await statusId(TicketStatus.DISCARDED), discardReason: TicketDiscardReason.EMAIL_RULE });
    expect(discarded.ticket.status).toBe(TicketStatus.DISCARDED);
    expect(discarded.ticket.discardReason).toBe(TicketDiscardReason.EMAIL_RULE);
    expect(discarded.ticket.excludedFromMetrics).toBe(false);
  });

  it('is born resolved by nobody and left out of the reports, unless the rule says it counts', async () => {
    const quiet = await create({ statusId: await statusId(TicketStatus.RESOLVED) });
    expect(quiet.ticket.status).toBe(TicketStatus.RESOLVED);
    expect(quiet.ticket.resolvedAt).toBeInstanceOf(Date);
    expect(quiet.ticket.resolvedById).toBeNull();
    expect(quiet.ticket.excludedFromMetrics).toBe(true);
    const counted = await create({ statusId: await statusId(TicketStatus.RESOLVED), statusCountsInMetrics: true });
    expect(counted.ticket.status).toBe(TicketStatus.RESOLVED);
    expect(counted.ticket.excludedFromMetrics).toBe(false);
    // Any other ticket counts
    expect((await create({})).ticket.excludedFromMetrics).toBe(false);
  });

  it('carries what its customer side does not get, and nothing muted by default', async () => {
    const quiet = { muted: 'all' as const, setBy: { by: 'rule' as const, label: 'Abuse', id: 'r', at: '2026-11-28T10:00:00.000Z' } };
    expect((await create({ customerNotices: quiet })).ticket.customerNotices).toEqual(quiet);
    expect((await create({})).ticket.customerNotices).toEqual({ muted: [] });
  });
});

describe('Who must not be emailed', () => {
  const members = new MockWorkspaceMemberRepository();
  const tickets = new MockTicketRepository();
  members.seed(member('contact', WorkspaceRole.USER));
  members.seed(member('stopped', WorkspaceRole.USER, true));
  members.seed(member('agent', WorkspaceRole.AGENT));
  const optOuts = new EmailOptOuts(members, null, tickets);

  it('leaves out people stopped installation-wide and contacts this workspace stopped', async () => {
    const blocked = await optOuts.blockedUserIds('ws', [user('contact'), user('stopped'), user('agent'), user('global', { emailsDisabled: true })]);
    expect([...blocked].sort()).toEqual(['global', 'stopped']);
  });

  it('only looks at the workspace that sends: the same contact elsewhere still gets emails', async () => {
    expect(await optOuts.allows('other-ws', user('stopped'))).toBe(true);
  });

  it('on a ticket a rule stopped, leaves out the customer side but not the team', async () => {
    await tickets.create(makeTicket({ id: 'quiet', workspaceId: 'ws' }));
    (await tickets.findById('quiet'))!.customerNotices = { muted: 'all' };
    const blocked = await optOuts.blockedUserIds('ws', [user('contact'), user('agent'), user('outsider')], 'quiet');
    expect([...blocked].sort()).toEqual(['contact', 'outsider']);
  });
});

describe('What rules do around the ticket', () => {
  const notices: SendNoticeProps[] = [];
  let members: MockWorkspaceMemberRepository;
  let participants: MockTicketParticipantRepository;
  let effects: ApplyEmailRuleEffects;
  const result = (extra: Partial<EmailRuleResult>): EmailRuleResult => ({ action: 'proceed', appliedRules: [{ id: 'r', name: 'Rule' }], ...extra });

  beforeEach(async () => {
    notices.length = 0;
    members = new MockWorkspaceMemberRepository();
    for (const m of [member('sender', WorkspaceRole.USER), member('agent-a', WorkspaceRole.AGENT), member('agent-b', WorkspaceRole.AGENT), member('admin', WorkspaceRole.ADMIN), member('customer', WorkspaceRole.USER)]) members.seed(m);
    const departments = new MockDepartmentMemberRepository();
    await departments.create(new DepartmentMember({ id: 'dm1', departmentId: 'd1', userId: 'agent-b' }));
    await departments.create(new DepartmentMember({ id: 'dm2', departmentId: 'd1', userId: 'customer' }));
    const fields = { findByWorkspaceId: async () => [new CustomFieldDefinition({ id: 'level', workspaceId: 'ws', name: 'Level', type: CustomFieldType.NUMBER, options: null, position: 0, required: true })] };
    const projects = new MockProjectRepository();
    await projects.create(new Project({ id: 'p1', name: 'P', description: null, workspaceId: 'ws' }));
    await projects.create(new Project({ id: 'p-other', name: 'P', description: null, workspaceId: 'elsewhere' }));
    participants = new MockTicketParticipantRepository();
    effects = new ApplyEmailRuleEffects(new FakeIdGenerator(), members, departments, fields as any, projects, participants, { send: async (p) => { notices.push(p); return { inApp: [], email: [], matrix: [] }; } });
  });

  it('keeps only what belongs to the workspace: the team as assignee, its own projects, valid field values', async () => {
    const { ticket } = await effects.before(result({ assigneeId: 'customer', projectId: 'p-other', customFields: { level: 'high', gone: 'x' } }), 'ws', user('sender'));
    expect(ticket).toEqual({ assigneeId: null, projectId: null, customFields: {}, doNotEmail: null });
    const ok = await effects.before(result({ assigneeId: 'agent-a', projectId: 'p1', customFields: { level: '3' } }), 'ws', user('sender'));
    expect(ok.ticket).toEqual({ assigneeId: 'agent-a', projectId: 'p1', customFields: { level: 3 }, doNotEmail: null });
  });

  it('flags the sender only with the "sender" scope, and only a contact', async () => {
    const onlyTicket = await effects.before(result({ doNotEmail: { id: 'r', name: 'Abuse' } }), 'ws', user('sender'));
    expect(onlyTicket.ticket.doNotEmail).toEqual({ id: 'r', name: 'Abuse' });
    expect((await members.findByWorkspaceAndUser('ws', 'sender'))!.emailsDisabled).toBe(false);

    const rule = { id: 'r', name: 'Robots' };
    const sender = await effects.before(result({ doNotEmail: rule, doNotEmailSender: rule }), 'ws', user('sender'));
    expect(sender.effects.emailsStopped).toEqual({ ...rule, scope: 'sender' });
    expect((await members.findByWorkspaceAndUser('ws', 'sender'))!.emailsDisabledReason).toEqual({ by: 'rule', ruleId: 'r', ruleName: 'Robots' });

    await effects.before(result({ doNotEmail: rule, doNotEmailSender: rule }), 'ws', user('agent-a'));
    expect((await members.findByWorkspaceAndUser('ws', 'agent-a'))!.emailsDisabled).toBe(false);
  });

  it('adds followers, tells the team once (never the customer, the assignee or a follower), and warns the admins of unassigned work', async () => {
    const ticket = makeTicket({ id: 't1', workspaceId: 'ws', reporterId: 'sender', assigneeId: null });
    const status = (await new TicketWorld().statuses().defaultFor(WS_A, TicketStatus.IN_PROGRESS));
    const done = await effects.after(
      result({ participantIds: ['agent-a', 'stranger'], notify: { userIds: ['agent-a', 'admin', 'sender'], departmentIds: ['d1'], rules: [{ id: 'r', name: 'Alerts' }] }, statusRule: { id: 'r', name: 'Alerts' } }),
      ticket, { id: 'ws', slug: 'acme' }, {}, status,
    );
    expect((await participants.findByTicketId('t1')).map((p) => p.userId)).toEqual(['agent-a']);
    expect(done.notified?.sort()).toEqual(['admin', 'agent-b']);
    expect(notices[0]).toMatchObject({ kind: 'email-rule-notice', userIds: done.notified, ticket: { id: 't1' }, fromWorkspace: true });
    expect(notices[1]).toMatchObject({ kind: 'email-rule-unassigned', data: { rule: 'Alerts', status: status.name } });
    expect(done.unassignedWork).toEqual({ statusId: status.getId(), statusName: status.name });
  });
});
