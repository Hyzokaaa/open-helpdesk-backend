import { ListEmailRulesQuery } from '../../../src/email-rule/application/queries/list-email-rules.query';
import { EmailRule, RuleAction } from '../../../src/email-rule/domain/entities/email-rule';
import { EmailRuleActionType } from '../../../src/email-rule/domain/enums/email-rule-action-type.enum';
import { EmailRuleRepository } from '../../../src/email-rule/domain/repositories/email-rule.repository';
import { DescribeWorkspacePeople } from '../../../src/workspace/domain/services/workspace-people-describe';
import { WorkspaceMember } from '../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../src/workspace/domain/enums/workspace-role.enum';
import { MockWorkspaceMemberRepository } from '../../mocks/mock-workspace-member.repository';
import { FakeS3Storage } from '../../mocks/fake-s3-storage';

const rule = (id: string, actions: RuleAction[]) =>
  new EmailRule({ id, workspaceId: 'ws', name: id, position: 0, isActive: true, stopProcessing: false, mailboxIds: [], conditions: [], actions } as any);

describe('Listing the email rules with the people they point at', () => {
  let members: MockWorkspaceMemberRepository;
  let rules: EmailRule[];
  let query: ListEmailRulesQuery;

  beforeEach(() => {
    members = new MockWorkspaceMemberRepository();
    const add = (userId: string, role: WorkspaceRole, workspaceId = 'ws') => {
      members.seed(new WorkspaceMember({ id: `m-${userId}`, workspaceId, userId, role } as any));
      members.setPerson(userId, { firstName: userId, lastName: 'X', email: `${userId}@x.test`, avatarKey: userId === 'ana' ? 'users/ana.png' : null });
    };
    add('ana', WorkspaceRole.AGENT);
    add('bea', WorkspaceRole.ADMIN);
    add('eva', WorkspaceRole.USER);
    add('otro', WorkspaceRole.AGENT, 'ws-2');
    add('nadie', WorkspaceRole.AGENT);
    rules = [];
    const repository = { findByWorkspaceId: async () => rules } as unknown as EmailRuleRepository;
    query = new ListEmailRulesQuery(repository, new DescribeWorkspacePeople(members, new FakeS3Storage()));
  });

  it('brings the assignee, the followers and those told, once each, with role and photo', async () => {
    rules = [
      rule('r1', [{ type: EmailRuleActionType.ASSIGN_TO, value: 'ana' }, { type: EmailRuleActionType.SET_PRIORITY, value: 'high' }]),
      rule('r2', [{ type: EmailRuleActionType.ADD_PARTICIPANTS, value: 'eva,ana' }, { type: EmailRuleActionType.NOTIFY, value: 'user:bea,department:d1' }]),
    ];
    const list = await query.execute({ workspaceId: 'ws' });
    expect(list.rules.map((r) => r.id)).toEqual(['r1', 'r2']);
    expect(Object.keys(list.people).sort()).toEqual(['ana', 'bea', 'eva']);
    expect(list.people.ana).toEqual({ userId: 'ana', firstName: 'ana', lastName: 'X', email: 'ana@x.test', role: 'agent', avatarUrl: 'https://fake-s3.com/users/ana.png', organizationName: null });
    expect(list.people.eva.role).toBe('user');
  });

  it('leaves out who is not in the workspace and nobody unmentioned comes', async () => {
    rules = [rule('r1', [{ type: EmailRuleActionType.ASSIGN_TO, value: 'otro' }, { type: EmailRuleActionType.ADD_PARTICIPANTS, value: 'gone' }])];
    const list = await query.execute({ workspaceId: 'ws' });
    expect(list.people).toEqual({});
  });
});
