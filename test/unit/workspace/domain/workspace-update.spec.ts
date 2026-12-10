import { UpdateWorkspace } from '../../../../src/workspace/domain/services/workspace-update';
import { EnsureWorkspacePermission } from '../../../../src/workspace/domain/services/workspace-ensure-permission';
import { Workspace } from '../../../../src/workspace/domain/entities/workspace';
import { WorkspaceMember } from '../../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { MockWorkspaceRepository } from '../../../mocks/mock-workspace.repository';
import { MockWorkspaceMemberRepository } from '../../../mocks/mock-workspace-member.repository';
import { AccessDeniedError, DomainValidationError, EntityNotFoundError } from '../../../../src/shared/domain/errors';

describe('Changing a workspace name, description and address', () => {
  let workspaces: MockWorkspaceRepository;
  let members: MockWorkspaceMemberRepository;
  const NOW = new Date('2026-12-07T12:00:00Z');
  const update = (props: { name?: string; description?: string; slug?: string }, userId = 'admin', isSystemAdmin = false, now = NOW, workspaceId = 'ws-1') =>
    new UpdateWorkspace(workspaces, new EnsureWorkspacePermission(members)).execute({ workspaceId, userId, isSystemAdmin, now, ...props });

  beforeEach(() => {
    workspaces = new MockWorkspaceRepository();
    members = new MockWorkspaceMemberRepository();
    workspaces.seed(new Workspace({ id: 'ws-1', name: 'Original', slug: 'customer-support-1ydy', description: 'desc' }));
    workspaces.seed(new Workspace({ id: 'ws-2', name: 'Other', slug: 'other', description: '' }));
    members.seed(new WorkspaceMember({ id: 'm1', workspaceId: 'ws-1', userId: 'admin', role: WorkspaceRole.ADMIN } as any));
    members.seed(new WorkspaceMember({ id: 'm2', workspaceId: 'ws-1', userId: 'super', role: WorkspaceRole.SUPERVISOR } as any));
  });

  it('lets its admins change the name and description, not its supervisors', async () => {
    const result = await update({ name: ' Updated ', description: 'new desc' });
    expect(result.name).toBe('Updated');
    expect(result.description).toBe('new desc');
    await expect(update({ name: 'X' }, 'super')).rejects.toThrow(AccessDeniedError);
    await expect(update({ name: '  ' })).rejects.toThrow(DomainValidationError);
  });

  it('moves to a new address and keeps the old one, so old links still find it', async () => {
    const result = await update({ slug: ' Customer-Support ' });
    expect(result.slug).toBe('customer-support');
    expect((await workspaces.findBySlugOrAlias('customer-support-1ydy'))?.getId()).toBe('ws-1');
    expect(await workspaces.findSlugOwnerId('customer-support-1ydy')).toBe('ws-1');
  });

  it('refuses an address another workspace has or had, a reserved word, or a malformed one', async () => {
    await expect(update({ slug: 'other' })).rejects.toThrow('already taken');
    await workspaces.changeSlug('ws-2', 'other', 'other-new', new Date('2026-01-01'));
    await expect(update({ slug: 'other' })).rejects.toThrow('already taken');
    await expect(update({ slug: 'deleted' })).rejects.toThrow('reserved');
    await expect(update({ slug: 'ab' })).rejects.toThrow(DomainValidationError);
    await expect(update({ slug: 'two--hyphens' })).rejects.toThrow(DomainValidationError);
    await expect(update({ slug: 'ñandú' })).rejects.toThrow(DomainValidationError);
  });

  it('changes it once every 30 days, except for a system administrator, and can take back its own old one', async () => {
    // The change counts from when it was made (the database's clock): made on the test's day
    await workspaces.changeSlug('ws-1', 'customer-support-1ydy', 'customer-support', new Date('2026-12-07T12:00:00Z'));
    await expect(update({ slug: 'helpdesk' }, 'admin', false, new Date('2026-12-20T12:00:00Z'))).rejects.toThrow('2027-01-06');
    const back = await update({ slug: 'customer-support-1ydy' }, 'sysadmin', true, new Date('2026-12-20T12:00:00Z'));
    expect(back.slug).toBe('customer-support-1ydy');
    expect((await workspaces.findBySlugOrAlias('customer-support'))?.getId()).toBe('ws-1');
    expect(await workspaces.findSlugOwnerId('customer-support-1ydy')).toBe('ws-1');
    // The same address is no change at all
    expect((await update({ slug: 'customer-support-1ydy' }, 'admin', false, new Date('2026-12-21'))).slug).toBe('customer-support-1ydy');
  });

  it('keeps a new address when something saves the workspace as it was read before the rename', async () => {
    const before = await workspaces.findById('ws-1');
    await update({ slug: 'customer-support' });
    // A slow save of the old read (a domain recheck, another settings form) does not take the old one back
    before!.palette = 'blue';
    await workspaces.update(before!);
    expect((await workspaces.findById('ws-1'))!.slug).toBe('customer-support');
  });

  it('is not found when the workspace does not exist', async () => {
    await expect(update({ name: 'X' }, 'admin', true, NOW, 'nope')).rejects.toThrow(EntityNotFoundError);
  });
});
