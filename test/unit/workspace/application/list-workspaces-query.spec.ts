import { ListWorkspacesQuery } from '../../../../src/workspace/application/queries/list-workspaces.query';
import { Workspace } from '../../../../src/workspace/domain/entities/workspace';
import { WorkspaceMember } from '../../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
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
  });

  it('tells system administrators the members, tickets, creation date and branding of each one', async () => {
    const list = await new ListWorkspacesQuery(members, workspaces).execute({ userId: 'sysadmin', isSystemAdmin: true });

    expect(list.find((w) => w.id === 'ws-1')).toMatchObject({
      logo: '/files/acme.png',
      icon: '/files/acme-icon.png',
      memberCount: 4,
      ticketCount: 120,
      createdAt: '2026-09-01T10:00:00.000Z',
    });
    // A workspace without figures yet still lists, with zeros
    expect(list.find((w) => w.id === 'ws-2')).toMatchObject({ logo: null, memberCount: 0, ticketCount: 0, createdAt: null });
  });

  it('keeps the list of a member to the workspaces they are in, without those figures', async () => {
    const list = await new ListWorkspacesQuery(members, workspaces).execute({ userId: 'agent' });

    expect(list.map((w) => w.slug)).toEqual(['acme']);
    expect(list[0]).not.toHaveProperty('ticketCount');
  });
});
