import { EVERY_FEATURE } from '../../../helpers/workspace-features';
import { ListWorkspacesQuery } from '../../../../src/workspace/application/queries/list-workspaces.query';
import { ListWorkspaceDirectoryQuery, workspaceDirectoryFilter } from '../../../../src/workspace/application/queries/list-workspace-directory.query';
import { Workspace } from '../../../../src/workspace/domain/entities/workspace';
import { WorkspaceMember } from '../../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { WorkspaceDirectorySortField, WorkspaceDirectoryStatus } from '../../../../src/workspace/domain/workspace-directory';
import { AccessDeniedError, DomainValidationError } from '../../../../src/shared/domain/errors';
import { MockWorkspaceMemberRepository } from '../../../mocks/mock-workspace-member.repository';
import { MockWorkspaceRepository } from '../../../mocks/mock-workspace.repository';

describe('The list of workspaces', () => {
  let workspaces: MockWorkspaceRepository;
  let members: MockWorkspaceMemberRepository;

  beforeEach(() => {
    workspaces = new MockWorkspaceRepository();
    members = new MockWorkspaceMemberRepository();
    workspaces.seed(new Workspace({ id: 'ws-1', name: 'Acme', slug: 'acme', description: '', logo: '/files/acme.png', icon: '/files/acme-icon.png' }));
    workspaces.seed(new Workspace({ id: 'ws-2', name: 'Globex', slug: 'globex', description: '' }));
    workspaces.setStats('ws-1', { memberCount: 4, ticketCount: 120, createdAt: new Date('2026-09-01T10:00:00Z') });
    members.seed(new WorkspaceMember({ id: 'm-1', workspaceId: 'ws-1', userId: 'agent', role: WorkspaceRole.AGENT }));
    members.seed(new WorkspaceMember({ id: 'm-2', workspaceId: 'ws-2', userId: 'sysadmin', role: WorkspaceRole.ADMIN }));
  });

  it('is the workspaces the person is a member of, without the directory\'s figures', async () => {
    const list = await new ListWorkspacesQuery(members, workspaces, EVERY_FEATURE).execute({ userId: 'agent' });

    expect(list.map((w) => w.slug)).toEqual(['acme']);
    expect(list[0]).not.toHaveProperty('ticketCount');
  });

  it('is also only their own for a system administrator, however many workspaces there are', async () => {
    const list = await new ListWorkspacesQuery(members, workspaces, EVERY_FEATURE).execute({ userId: 'sysadmin' });
    expect(list.map((w) => w.slug)).toEqual(['globex']);
  });

  it('keeps the newest workspace first, as the memberships come, not by name', async () => {
    members.seed(new WorkspaceMember({ id: 'm-3', workspaceId: 'ws-1', userId: 'sysadmin', role: WorkspaceRole.AGENT }));
    const list = await new ListWorkspacesQuery(members, workspaces, EVERY_FEATURE).execute({ userId: 'sysadmin' });
    expect(list.map((w) => w.slug)).toEqual(['globex', 'acme']);
  });
});

describe('The directory of every workspace (system administrators)', () => {
  let workspaces: MockWorkspaceRepository;
  let members: MockWorkspaceMemberRepository;
  const ask = (over: Record<string, unknown> = {}) =>
    new ListWorkspaceDirectoryQuery(workspaces, members).execute({ request: { page: 1, limit: 20, sortBy: 'name' }, userId: 'sysadmin', isSystemAdmin: true, ...over } as any);

  beforeEach(() => {
    workspaces = new MockWorkspaceRepository();
    members = new MockWorkspaceMemberRepository();
    workspaces.seed(new Workspace({ id: 'ws-1', name: 'Acme', slug: 'acme', description: '', logo: '/files/acme.png', icon: '/files/acme-icon.png' }));
    workspaces.seed(new Workspace({ id: 'ws-2', name: 'Globex', slug: 'globex', description: '' }));
    workspaces.setStats('ws-1', { memberCount: 4, ticketCount: 120, createdAt: new Date('2026-09-01T10:00:00Z') });
    members.seed(new WorkspaceMember({ id: 'm-2', workspaceId: 'ws-2', userId: 'sysadmin', role: WorkspaceRole.ADMIN }));
  });

  it('lists every workspace with members, tickets, creation date and branding, and says where the admin is a member', async () => {
    const page = await ask();

    expect(page.total).toBe(2);
    expect(page.items[0]).toMatchObject({ slug: 'acme', role: null, logo: '/files/acme.png', icon: '/files/acme-icon.png', memberCount: 4, ticketCount: 120, createdAt: '2026-09-01T10:00:00.000Z' });
    // A workspace without figures yet still lists, with zeros
    expect(page.items[1]).toMatchObject({ slug: 'globex', role: WorkspaceRole.ADMIN, memberCount: 0, ticketCount: 0, createdAt: null });
  });

  it('searches and pages', async () => {
    const page = await ask({ request: { page: 1, limit: 1, search: 'glob' } });
    expect(page.items.map((w) => w.slug)).toEqual(['globex']);
  });

  it('gives only the workspaces the admin is not a member of when asked for the others', async () => {
    const page = await ask({ request: { page: 1, limit: 20, membership: 'others' } });
    expect(page.items.map((w) => w.slug)).toEqual(['acme']);
    expect(page.total).toBe(1);
  });

  it('counts a workspace that suspended the admin among the others, since their own list leaves it out', async () => {
    members.seed(new WorkspaceMember({ id: 'm-3', workspaceId: 'ws-1', userId: 'sysadmin', role: WorkspaceRole.AGENT, suspended: true }));
    const page = await ask({ request: { page: 1, limit: 20, membership: 'others' } });
    expect(page.items.map((w) => w.slug)).toEqual(['acme']);
  });

  it('refuses an unknown membership', async () => {
    await expect(ask({ request: { page: 1, limit: 20, membership: 'mine' } })).rejects.toThrow(DomainValidationError);
  });

  it('is for system administrators only', async () => {
    await expect(ask({ isSystemAdmin: false })).rejects.toThrow(AccessDeniedError);
  });

  it('sorts names A→Z and figures largest first unless told, and refuses unknown columns or statuses', () => {
    expect(workspaceDirectoryFilter({ page: 1, limit: 20 })).toMatchObject({ sortBy: WorkspaceDirectorySortField.CREATED_AT, sortOrder: 'desc', status: WorkspaceDirectoryStatus.ALL });
    expect(workspaceDirectoryFilter({ page: 1, limit: 20, sortBy: 'ownerName' }).sortOrder).toBe('asc');
    expect(() => workspaceDirectoryFilter({ page: 1, limit: 20, sortBy: 'secret' })).toThrow(DomainValidationError);
    expect(() => workspaceDirectoryFilter({ page: 1, limit: 20, status: 'deleted' })).toThrow(DomainValidationError);
  });
});
