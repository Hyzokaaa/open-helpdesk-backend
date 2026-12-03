import { workspaceManagesPerson } from '../../../../src/workspace/domain/member-preferences-scope';
import { UpdateMemberPreferences } from '../../../../src/workspace/domain/services/workspace-member-update-preferences';
import { WorkspaceMember } from '../../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { User } from '../../../../src/user/domain/entities/user';
import { AccessDeniedError, DomainValidationError, EntityNotFoundError } from '../../../../src/shared/domain/errors';
import { MockWorkspaceMemberRepository } from '../../../mocks/mock-workspace-member.repository';
import { MockUserRepository } from '../../../mocks/mock-user.repository';

const member = (workspaceId: string, role: WorkspaceRole, userId = 'u-1') =>
  new WorkspaceMember({ id: `${workspaceId}-${userId}`, workspaceId, userId, role });

describe('workspaceManagesPerson: whose preferences a workspace admin may change', () => {
  it('someone who is only in this workspace, and not as an admin', () => {
    for (const role of [WorkspaceRole.USER, WorkspaceRole.AGENT, WorkspaceRole.SUPERVISOR]) {
      expect(workspaceManagesPerson([member('ws-1', role)], 'ws-1', false)).toBe(true);
    }
  });

  it('never an admin of it, nor a system admin', () => {
    expect(workspaceManagesPerson([member('ws-1', WorkspaceRole.ADMIN)], 'ws-1', false)).toBe(false);
    expect(workspaceManagesPerson([member('ws-1', WorkspaceRole.USER)], 'ws-1', true)).toBe(false);
  });

  it('never someone who is in another workspace too, whatever their role there', () => {
    expect(workspaceManagesPerson([member('ws-1', WorkspaceRole.USER), member('ws-2', WorkspaceRole.USER)], 'ws-1', false)).toBe(false);
    expect(workspaceManagesPerson([member('ws-2', WorkspaceRole.USER)], 'ws-1', false)).toBe(false);
  });
});

describe('UpdateMemberPreferences', () => {
  let members: MockWorkspaceMemberRepository;
  let users: MockUserRepository;

  beforeEach(async () => {
    members = new MockWorkspaceMemberRepository();
    users = new MockUserRepository();
    await users.create(new User({
      id: 'u-1', email: 'ana@acme.test', password: 'x', firstName: 'Ana', lastName: 'Test',
      isActive: true, isSystemAdmin: false, isEmailVerified: true, language: 'en', theme: 'system',
    }));
  });

  it('changes the preferences of someone the workspace alone has, and tells what changed', async () => {
    await members.create(member('ws-1', WorkspaceRole.USER));
    const { before, after } = await new UpdateMemberPreferences(members, users).execute({
      workspaceId: 'ws-1', userId: 'u-1', language: 'es', timezone: 'Europe/Madrid', ticketOpenMode: 'panel',
    });
    expect(before).toMatchObject({ language: 'en', timezone: 'auto', ticketOpenMode: null });
    expect(after).toMatchObject({ language: 'es', timezone: 'Europe/Madrid', ticketOpenMode: 'panel' });
    expect((await users.findById('u-1'))!.dateFormat).toBe('DD/MM/YYYY');
  });

  it('refuses someone who is in another workspace too, without changing anything', async () => {
    await members.create(member('ws-1', WorkspaceRole.USER));
    await members.create(member('ws-2', WorkspaceRole.ADMIN));
    await expect(new UpdateMemberPreferences(members, users).execute({ workspaceId: 'ws-1', userId: 'u-1', language: 'es' }))
      .rejects.toThrow(AccessDeniedError);
    expect((await users.findById('u-1'))!.language).toBe('en');
  });

  it('does not find someone who is not in the workspace', async () => {
    await members.create(member('ws-2', WorkspaceRole.USER));
    await expect(new UpdateMemberPreferences(members, users).execute({ workspaceId: 'ws-1', userId: 'u-1', language: 'es' }))
      .rejects.toThrow(EntityNotFoundError);
  });

  it('checks the values as when the person changes them', async () => {
    await members.create(member('ws-1', WorkspaceRole.USER));
    await expect(new UpdateMemberPreferences(members, users).execute({ workspaceId: 'ws-1', userId: 'u-1', language: 'klingon' }))
      .rejects.toThrow(DomainValidationError);
  });
});
