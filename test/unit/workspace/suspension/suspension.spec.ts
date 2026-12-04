import { EnsureWorkspacePermission } from '../../../../src/workspace/domain/services/workspace-ensure-permission';
import { ToggleSystemAdmin } from '../../../../src/user/domain/services/user-toggle-system-admin';
import { MockWorkspaceMemberRepository } from '../../../mocks/mock-workspace-member.repository';
import { WorkspaceMember } from '../../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { Workspace } from '../../../../src/workspace/domain/entities/workspace';
import { User } from '../../../../src/user/domain/entities/user';
import { Account } from '../../../../src/account/domain/entities/account';
import { ReactivateWorkspace, SuspendWorkspace } from '../../../../src/workspace/domain/services/workspace-suspension';
import { ToggleUserActive } from '../../../../src/user/domain/services/user-toggle-active';
import { ReactivateUser, SuspendUser } from '../../../../src/user/domain/services/user-suspension';
import { WorkspaceSuspensionGuard, WorkspaceSuspendedException } from '../../../../src/workspace/infrastructure/nest/guards/workspace-suspension.guard';
import { DomainValidationError, WorkspaceSuspendedError } from '../../../../src/shared/domain/errors';
import { MockWorkspaceRepository } from '../../../mocks/mock-workspace.repository';
import { MockUserRepository } from '../../../mocks/mock-user.repository';
import { MockAccountRepository } from '../../../mocks/mock-account.repository';

const workspace = (id: string, accountId: string | null = 'acc-1') => new Workspace({ id, name: id, slug: id, description: '', accountId });
const user = (id: string, extra: Partial<ConstructorParameters<typeof User>[0]> = {}) => new User({
  id, email: `${id}@acme.test`, password: 'hashed', firstName: id, lastName: 'Test',
  isActive: true, isSystemAdmin: false, isEmailVerified: true, language: 'en', theme: 'system', ...extra,
} as ConstructorParameters<typeof User>[0]);

describe('Suspending a workspace', () => {
  let workspaces: MockWorkspaceRepository;
  beforeEach(() => {
    workspaces = new MockWorkspaceRepository();
    workspaces.seed(workspace('ws-1'));
  });

  it('turns it off everywhere it is reached by id, keeping it for administrators and by slug', async () => {
    await new SuspendWorkspace(workspaces).execute({ workspaceId: 'ws-1', reason: ' Phishing ', suspendedById: 'admin' });
    expect(await workspaces.findById('ws-1')).toBeNull();
    expect(await workspaces.findAll()).toHaveLength(0);
    const kept = await workspaces.findByIdIncludingSuspended('ws-1');
    expect(kept?.isSuspended()).toBe(true);
    expect(kept?.suspendedReason).toBe('Phishing');
    expect((await workspaces.findBySlug('ws-1'))?.isSuspended()).toBe(true);
    expect(await workspaces.findAll(undefined, true)).toHaveLength(1);
  });

  it('needs a reason, and cannot be suspended twice', async () => {
    await expect(new SuspendWorkspace(workspaces).execute({ workspaceId: 'ws-1', reason: '  ', suspendedById: 'admin' })).rejects.toThrow(DomainValidationError);
    await new SuspendWorkspace(workspaces).execute({ workspaceId: 'ws-1', reason: 'Abuse', suspendedById: 'admin' });
    await expect(new SuspendWorkspace(workspaces).execute({ workspaceId: 'ws-1', reason: 'Again', suspendedById: 'admin' })).rejects.toThrow(DomainValidationError);
  });

  it('comes back on reactivation, remembering when the suspension ran', async () => {
    const from = new Date('2026-12-01T10:00:00Z');
    const to = new Date('2026-12-02T10:00:00Z');
    await new SuspendWorkspace(workspaces).execute({ workspaceId: 'ws-1', reason: 'Abuse', suspendedById: 'admin', now: from });
    const { workspace: back, reason } = await new ReactivateWorkspace(workspaces).execute({ workspaceId: 'ws-1', now: to });
    expect(reason).toBe('Abuse');
    expect(back.isSuspended()).toBe(false);
    expect(await workspaces.findById('ws-1')).not.toBeNull();
    expect(back.arrivedWhileSuspended(new Date('2026-12-01T18:00:00Z'))).toBe(true);
    expect(back.arrivedWhileSuspended(new Date('2026-12-02T11:00:00Z'))).toBe(false);
    expect(back.arrivedWhileSuspended(new Date('2026-11-30T11:00:00Z'))).toBe(false);
  });
});

describe('Suspending a person', () => {
  let workspaces: MockWorkspaceRepository;
  let users: MockUserRepository;
  let accounts: MockAccountRepository;
  let revoked: string[];
  const services = () => ({
    suspend: new SuspendUser(users, accounts, workspaces, { execute: async ({ userId }: { userId: string }) => { revoked.push(userId); } } as never),
    reactivate: new ReactivateUser(users, accounts, workspaces),
  });

  beforeEach(async () => {
    workspaces = new MockWorkspaceRepository();
    users = new MockUserRepository();
    accounts = new MockAccountRepository();
    revoked = [];
    users.seed(user('owner'));
    users.seed(user('admin', { isSystemAdmin: true }));
    await accounts.create(new Account({ id: 'acc-1', ownerId: 'owner', name: 'Acme' } as ConstructorParameters<typeof Account>[0]));
    workspaces.seed(workspace('ws-owned'));
    workspaces.seed(workspace('ws-own-reason'));
    workspaces.seed(workspace('ws-other', 'acc-2'));
  });

  it('signs them out of the app and suspends the workspaces they own, not those they are only in', async () => {
    const { workspaceIds } = await services().suspend.execute({ userId: 'owner', reason: 'Phishing', suspendedById: 'admin' });
    const owner = await users.findById('owner');
    expect(owner?.isActive).toBe(false);
    expect(owner?.suspendedReason).toBe('Phishing');
    expect(revoked).toEqual(['owner']);
    expect(workspaceIds.sort()).toEqual(['ws-own-reason', 'ws-owned']);
    expect((await workspaces.findByIdIncludingSuspended('ws-owned'))?.suspendedWithOwner).toBe(true);
    expect(await workspaces.findById('ws-other')).not.toBeNull();
  });

  it('brings back with them only the workspaces suspended because of them', async () => {
    await new SuspendWorkspace(workspaces).execute({ workspaceId: 'ws-own-reason', reason: 'Spam on its own', suspendedById: 'admin' });
    await services().suspend.execute({ userId: 'owner', reason: 'Phishing', suspendedById: 'admin' });
    const { workspaceIds, reason } = await services().reactivate.execute({ userId: 'owner' });
    expect(reason).toBe('Phishing');
    expect(workspaceIds).toEqual(['ws-owned']);
    expect((await users.findById('owner'))?.isActive).toBe(true);
    expect((await workspaces.findByIdIncludingSuspended('ws-own-reason'))?.isSuspended()).toBe(true);
  });

  it('cannot be undone by simply activating them, which would leave their workspaces suspended', async () => {
    await services().suspend.execute({ userId: 'owner', reason: 'Phishing', suspendedById: 'admin' });
    await expect(new ToggleUserActive(users).execute({ targetUserId: 'owner', isActive: true, requestingUserId: 'admin' })).rejects.toThrow(DomainValidationError);
    expect((await users.findById('owner'))?.isActive).toBe(false);
  });

  it('gives back on reactivation the state they had: someone already deactivated stays deactivated', async () => {
    await users.update(Object.assign(user('owner'), { isActive: false }));
    await services().suspend.execute({ userId: 'owner', reason: 'Phishing', suspendedById: 'admin' });
    await services().reactivate.execute({ userId: 'owner' });
    expect((await users.findById('owner'))?.isActive).toBe(false);
    expect((await workspaces.findById('ws-owned'))).not.toBeNull();
  });

  it('stays deactivated after reactivating when an administrator deactivated them meanwhile', async () => {
    await services().suspend.execute({ userId: 'owner', reason: 'Phishing', suspendedById: 'admin' });
    await new ToggleUserActive(users).execute({ targetUserId: 'owner', isActive: false, requestingUserId: 'admin' });
    await services().reactivate.execute({ userId: 'owner' });
    expect((await users.findById('owner'))?.isActive).toBe(false);
  });

  it('completes a suspension that stopped halfway when suspended again, and only then is "already suspended"', async () => {
    const failing = Object.create(workspaces) as MockWorkspaceRepository;
    let calls = 0;
    failing.suspend = async (...args: Parameters<MockWorkspaceRepository['suspend']>) => { if (++calls === 2) throw new Error('db down'); return workspaces.suspend(...args); };
    await expect(new SuspendUser(users, accounts, failing, { execute: async () => undefined } as never).execute({ userId: 'owner', reason: 'Phishing', suspendedById: 'admin' })).rejects.toThrow('db down');

    const { workspaceIds } = await services().suspend.execute({ userId: 'owner', reason: 'Phishing', suspendedById: 'admin' });
    expect(workspaceIds).toHaveLength(1);
    expect(await workspaces.findAll()).toHaveLength(1);
    await expect(services().suspend.execute({ userId: 'owner', reason: 'Phishing', suspendedById: 'admin' })).rejects.toThrow('already suspended');
  });

  it('cannot make a suspended person a system administrator', async () => {
    await services().suspend.execute({ userId: 'owner', reason: 'Phishing', suspendedById: 'admin' });
    await expect(new ToggleSystemAdmin(users).execute({ targetUserId: 'owner', isSystemAdmin: true, requestingUserId: 'admin' })).rejects.toThrow(DomainValidationError);
  });

  it('never suspends a system administrator', async () => {
    await expect(services().suspend.execute({ userId: 'admin', reason: 'x', suspendedById: 'admin' })).rejects.toThrow(DomainValidationError);
  });
});

describe('Requests to a suspended workspace', () => {
  const context = (params: Record<string, string>, user: { userId?: string; isSystemAdmin: boolean } | undefined) => ({
    getType: () => 'http',
    switchToHttp: () => ({ getRequest: () => ({ params, user }) }),
  }) as any;

  it('are turned away with "suspended" and its reason, except for system administrators', async () => {
    const workspaces = new MockWorkspaceRepository();
    workspaces.seed(workspace('acme'));
    await new SuspendWorkspace(workspaces).execute({ workspaceId: 'acme', reason: 'Non-payment', suspendedById: 'admin' });
    const members = new MockWorkspaceMemberRepository();
    members.seed(new WorkspaceMember({ id: 'm-1', workspaceId: 'acme', userId: 'ana', role: WorkspaceRole.AGENT }));
    const guard = new WorkspaceSuspensionGuard(workspaces as any, members as any);

    await expect(guard.canActivate(context({ slug: 'acme' }, { userId: 'ana', isSystemAdmin: false }))).rejects.toBeInstanceOf(WorkspaceSuspendedException);
    // The reason only to its members: a portal visitor or anyone else signed in learns only that it is not available
    await expect(guard.canActivate(context({ slug: 'acme' }, { userId: 'ana', isSystemAdmin: false }))).rejects.toMatchObject({ response: { code: 'workspace-suspended', reason: 'Non-payment' } });
    await expect(guard.canActivate(context({ slug: 'acme' }, { userId: 'stranger', isSystemAdmin: false }))).rejects.toMatchObject({ response: { reason: null, message: 'This workspace is not available' } });
    await expect(guard.canActivate(context({ slug: 'acme' }, undefined))).rejects.toMatchObject({ response: { code: 'workspace-suspended', reason: null, message: 'This workspace is not available' } });
    await expect(guard.canActivate(context({ slug: 'acme' }, { isSystemAdmin: true }))).resolves.toBe(true);
    await expect(guard.canActivate(context({}, { isSystemAdmin: false }))).resolves.toBe(true);
  });
});

describe('A member of a suspended workspace', () => {
  it('is turned away by the permission check every member request goes through, slug or not; a system admin is not', async () => {
    const members = new MockWorkspaceMemberRepository();
    members.seed(new WorkspaceMember({ id: 'm-1', workspaceId: 'acme', userId: 'ana', role: WorkspaceRole.ADMIN, workspaceSuspended: true }));
    const ensure = new EnsureWorkspacePermission(members);

    await expect(ensure.execute({ workspaceId: 'acme', userId: 'ana' })).rejects.toBeInstanceOf(WorkspaceSuspendedError);
    await expect(ensure.execute({ workspaceId: 'acme', userId: 'ana' })).rejects.toMatchObject({ code: 'workspace-suspended' });
    await expect(ensure.execute({ workspaceId: 'acme', userId: 'root', isSystemAdmin: true })).resolves.toMatchObject({ role: WorkspaceRole.ADMIN });
  });
});
