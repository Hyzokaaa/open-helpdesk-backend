import { personLockReason } from '../../../../src/workspace/domain/member-preferences-scope';
import { SetMemberSuspended } from '../../../../src/workspace/domain/services/workspace-member-set-suspended';
import { ChangeMemberLoginEmail } from '../../../../src/workspace/domain/services/workspace-member-change-email';
import { EnsureWorkspacePermission } from '../../../../src/workspace/domain/services/workspace-ensure-permission';
import { WorkspaceMember } from '../../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { User } from '../../../../src/user/domain/entities/user';
import { AccessDeniedError, ConflictError, DomainValidationError } from '../../../../src/shared/domain/errors';
import { MockWorkspaceMemberRepository } from '../../../mocks/mock-workspace-member.repository';
import { MockUserRepository } from '../../../mocks/mock-user.repository';

const member = (workspaceId: string, role: WorkspaceRole, userId = 'u-1') =>
  new WorkspaceMember({ id: `${workspaceId}-${userId}`, workspaceId, userId, role });

const person = (id: string, email: string) => new User({
  id, email, password: 'x', firstName: id, lastName: '', isActive: true, isSystemAdmin: false,
  isEmailVerified: true, language: 'en', theme: 'system',
});

describe('personLockReason: why a workspace admin may not change someone', () => {
  it('names the cause, or none when the workspace may', () => {
    expect(personLockReason([member('ws-1', WorkspaceRole.AGENT)], 'ws-1', false)).toBeNull();
    expect(personLockReason([member('ws-1', WorkspaceRole.AGENT)], 'ws-1', true)).toBe('system-admin');
    expect(personLockReason([member('ws-1', WorkspaceRole.ADMIN)], 'ws-1', false)).toBe('workspace-admin');
    expect(personLockReason([member('ws-1', WorkspaceRole.USER), member('ws-2', WorkspaceRole.USER)], 'ws-1', false)).toBe('other-workspaces');
  });
});

describe('Suspending a member in a workspace', () => {
  let members: MockWorkspaceMemberRepository;

  beforeEach(async () => {
    members = new MockWorkspaceMemberRepository();
    await members.create(member('ws-1', WorkspaceRole.AGENT, 'agent'));
    await members.create(member('ws-1', WorkspaceRole.ADMIN, 'admin'));
    await members.create(member('ws-2', WorkspaceRole.AGENT, 'agent'));
  });

  it('keeps them out of that workspace only, and lets them back in', async () => {
    const service = new SetMemberSuspended(members);
    expect(await service.execute({ workspaceId: 'ws-1', userId: 'agent', suspended: true, actorId: 'admin', actorIsSystemAdmin: false })).toEqual({ changed: true });

    const ensure = new EnsureWorkspacePermission(members);
    await expect(ensure.execute({ workspaceId: 'ws-1', userId: 'agent' })).rejects.toThrow(AccessDeniedError);
    await expect(ensure.execute({ workspaceId: 'ws-2', userId: 'agent' })).resolves.toMatchObject({ role: WorkspaceRole.AGENT });

    await service.execute({ workspaceId: 'ws-1', userId: 'agent', suspended: false, actorId: 'admin', actorIsSystemAdmin: false });
    await expect(ensure.execute({ workspaceId: 'ws-1', userId: 'agent' })).resolves.toMatchObject({ role: WorkspaceRole.AGENT });
  });

  it('does not let anyone suspend themselves, nor a workspace admin suspend another admin', async () => {
    const service = new SetMemberSuspended(members);
    await expect(service.execute({ workspaceId: 'ws-1', userId: 'admin', suspended: true, actorId: 'admin', actorIsSystemAdmin: false })).rejects.toThrow(DomainValidationError);
    await expect(service.execute({ workspaceId: 'ws-1', userId: 'admin', suspended: true, actorId: 'other', actorIsSystemAdmin: false })).rejects.toThrow(AccessDeniedError);
    expect(await service.execute({ workspaceId: 'ws-1', userId: 'admin', suspended: true, actorId: 'sysadmin', actorIsSystemAdmin: true })).toEqual({ changed: true });
  });
});

describe('ChangeMemberLoginEmail', () => {
  let members: MockWorkspaceMemberRepository;
  let users: MockUserRepository;

  beforeEach(async () => {
    members = new MockWorkspaceMemberRepository();
    users = new MockUserRepository();
    await users.create(person('u-1', 'ana@old.example'));
    await users.create(person('u-2', 'taken@acme.example'));
  });

  it('changes the address of someone the workspace alone has, and returns the old one', async () => {
    await members.create(member('ws-1', WorkspaceRole.USER));
    const result = await new ChangeMemberLoginEmail(members, users).execute({ workspaceId: 'ws-1', userId: 'u-1', email: ' Ana@New.Example ' });
    expect(result?.before).toBe('ana@old.example');
    expect((await users.findById('u-1'))!.email).toBe('ana@new.example');
  });

  it('refuses someone with a say elsewhere, a taken address and a malformed one', async () => {
    await members.create(member('ws-1', WorkspaceRole.USER));
    const service = new ChangeMemberLoginEmail(members, users);
    await expect(service.execute({ workspaceId: 'ws-1', userId: 'u-1', email: 'taken@acme.example' })).rejects.toThrow(ConflictError);
    await expect(service.execute({ workspaceId: 'ws-1', userId: 'u-1', email: 'not-an-email' })).rejects.toThrow(DomainValidationError);

    await members.create(member('ws-2', WorkspaceRole.USER));
    await expect(service.execute({ workspaceId: 'ws-1', userId: 'u-1', email: 'ana@new.example' })).rejects.toThrow(AccessDeniedError);
    expect((await users.findById('u-1'))!.email).toBe('ana@old.example');
  });

  it('changes nothing when the address is the same', async () => {
    await members.create(member('ws-1', WorkspaceRole.USER));
    expect(await new ChangeMemberLoginEmail(members, users).execute({ workspaceId: 'ws-1', userId: 'u-1', email: 'ANA@old.example' })).toBeNull();
  });
});
