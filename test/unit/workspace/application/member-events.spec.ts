import { ChangeMemberRoleCommand } from '../../../../src/workspace/application/commands/change-member-role.command';
import { RemoveMemberCommand } from '../../../../src/workspace/application/commands/remove-member.command';
import { ChangeWorkspaceMemberRole } from '../../../../src/workspace/domain/services/workspace-change-member-role';
import { RemoveWorkspaceMember } from '../../../../src/workspace/domain/services/workspace-remove-member';
import { EnsureWorkspacePermission } from '../../../../src/workspace/domain/services/workspace-ensure-permission';
import { CreateAuditLogEntry } from '../../../../src/audit-log/domain/services/audit-log-create';
import { WorkspaceMember } from '../../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import {
  WORKSPACE_MEMBER_REMOVED_EVENT, WORKSPACE_MEMBER_ROLE_CHANGED_EVENT,
} from '../../../../src/workspace/domain/workspace-member-events';
import { MockWorkspaceMemberRepository } from '../../../mocks/mock-workspace-member.repository';
import { MockAuditLogRepository } from '../../../mocks/mock-audit-log.repository';
import { FakeIdGenerator } from '../../../mocks/fake-id-generator';
import { FakeEventPublisher } from '../../../mocks/fake-event-publisher';

describe('Workspace member events', () => {
  let members: MockWorkspaceMemberRepository;
  let audit: MockAuditLogRepository;
  let events: FakeEventPublisher;

  beforeEach(() => {
    members = new MockWorkspaceMemberRepository();
    audit = new MockAuditLogRepository();
    events = new FakeEventPublisher();
    members.seed(new WorkspaceMember({ id: 'm-1', workspaceId: 'ws-1', userId: 'admin', role: WorkspaceRole.ADMIN }));
    members.seed(new WorkspaceMember({ id: 'm-2', workspaceId: 'ws-1', userId: 'carol', role: WorkspaceRole.USER }));
  });

  const changeRole = (newRole: WorkspaceRole) => new ChangeMemberRoleCommand(
    new ChangeWorkspaceMemberRole(members),
    new CreateAuditLogEntry(new FakeIdGenerator(), audit),
    events,
  ).execute({
    workspaceId: 'ws-1', targetUserId: 'carol', newRole, requestingUserId: 'admin', isSystemAdmin: false, targetLabel: 'Carol',
  });

  it('a role change publishes the role before and after, and who changed it', async () => {
    await changeRole(WorkspaceRole.AGENT);

    expect(events.events).toEqual([{
      event: WORKSPACE_MEMBER_ROLE_CHANGED_EVENT,
      data: { workspaceId: 'ws-1', userId: 'carol', previousRole: WorkspaceRole.USER, role: WorkspaceRole.AGENT, actorId: 'admin' },
    }]);
    expect(audit.entries[0].metadata).toMatchObject({ before: { role: WorkspaceRole.USER }, after: { role: WorkspaceRole.AGENT } });
  });

  it('setting the same role publishes nothing', async () => {
    await changeRole(WorkspaceRole.USER);
    expect(events.events).toEqual([]);
  });

  it('a failed role change publishes nothing', async () => {
    await expect(new ChangeMemberRoleCommand(
      new ChangeWorkspaceMemberRole(members),
      new CreateAuditLogEntry(new FakeIdGenerator(), audit),
      events,
    ).execute({
      workspaceId: 'ws-1', targetUserId: 'carol', newRole: WorkspaceRole.ADMIN, requestingUserId: 'carol', isSystemAdmin: false, targetLabel: 'Carol',
    })).rejects.toThrow();
    expect(events.events).toEqual([]);
  });

  it('a removal publishes the role the member had', async () => {
    await changeRole(WorkspaceRole.SUPERVISOR);
    events.events.length = 0;

    await new RemoveMemberCommand(
      new RemoveWorkspaceMember(members),
      new EnsureWorkspacePermission(members),
      new CreateAuditLogEntry(new FakeIdGenerator(), audit),
      events,
    ).execute({ workspaceId: 'ws-1', userId: 'carol', requestingUserId: 'admin', isSystemAdmin: false, targetLabel: 'Carol' });

    expect(events.events).toEqual([{
      event: WORKSPACE_MEMBER_REMOVED_EVENT,
      data: { workspaceId: 'ws-1', userId: 'carol', role: WorkspaceRole.SUPERVISOR },
    }]);
  });
});

describe('Staff of an account', () => {
  it('lists staff memberships in the account\'s live workspaces, one per workspace, without contacts', async () => {
    const members = new MockWorkspaceMemberRepository();
    members.setWorkspaceAccount('ws-1', 'acc-1');
    members.setWorkspaceAccount('ws-2', 'acc-1');
    members.setWorkspaceAccount('ws-gone', 'acc-1', true);
    members.setWorkspaceAccount('ws-other', 'acc-2');
    members.seed(new WorkspaceMember({ id: 'a', workspaceId: 'ws-1', userId: 'ann', role: WorkspaceRole.ADMIN }));
    members.seed(new WorkspaceMember({ id: 'b', workspaceId: 'ws-2', userId: 'ann', role: WorkspaceRole.AGENT }));
    members.seed(new WorkspaceMember({ id: 'c', workspaceId: 'ws-1', userId: 'cus', role: WorkspaceRole.USER }));
    members.seed(new WorkspaceMember({ id: 'd', workspaceId: 'ws-gone', userId: 'bob', role: WorkspaceRole.AGENT }));
    members.seed(new WorkspaceMember({ id: 'e', workspaceId: 'ws-other', userId: 'eve', role: WorkspaceRole.AGENT }));

    expect(await members.findStaffOfAccount('acc-1')).toEqual([
      { userId: 'ann', workspaceId: 'ws-1', role: WorkspaceRole.ADMIN, memberSuspended: false, workspaceSuspended: false },
      { userId: 'ann', workspaceId: 'ws-2', role: WorkspaceRole.AGENT, memberSuspended: false, workspaceSuspended: false },
    ]);
  });

  it('counts the active staff of every live workspace of the account, also one left with none', async () => {
    const members = new MockWorkspaceMemberRepository();
    members.setWorkspaceAccount('ws-1', 'acc-1');
    members.setWorkspaceAccount('ws-2', 'acc-1');
    members.setWorkspaceAccount('ws-gone', 'acc-1', true);
    members.setWorkspaceAccount('ws-off', 'acc-1', false, true);
    members.setWorkspaceAccount('ws-other', 'acc-2');
    members.seed(new WorkspaceMember({ id: 'a', workspaceId: 'ws-1', userId: 'ann', role: WorkspaceRole.ADMIN }));
    members.seed(new WorkspaceMember({ id: 'b', workspaceId: 'ws-1', userId: 'bob', role: WorkspaceRole.AGENT }));
    members.seed(new WorkspaceMember({ id: 'c', workspaceId: 'ws-1', userId: 'cus', role: WorkspaceRole.USER }));
    members.seed(new WorkspaceMember({ id: 'd', workspaceId: 'ws-2', userId: 'ann', role: WorkspaceRole.ADMIN, suspended: true }));
    members.seed(new WorkspaceMember({ id: 'e', workspaceId: 'ws-off', userId: 'ann', role: WorkspaceRole.ADMIN }));

    expect((await members.findActiveStaffByWorkspace('acc-1')).map((w) => [w.workspaceId, w.activeStaff])).toEqual([['ws-1', 2], ['ws-2', 0]]);
  });
});
