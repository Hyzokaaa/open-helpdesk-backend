import { Department } from '../../../src/department/domain/entities/department';
import { DepartmentMember } from '../../../src/department/domain/entities/department-member';
import { DepartmentTeam } from '../../../src/department/domain/entities/department-team';
import { SetDepartmentMembers } from '../../../src/department/domain/services/department-members-set';
import { SetDepartmentTeams } from '../../../src/department/domain/services/department-teams-set';
import { SetTeamDepartments } from '../../../src/department/domain/services/department-teams-of-team-set';
import { SetTeamDepartmentsCommand } from '../../../src/department/application/commands/set-team-departments.command';
import { AccessDeniedError } from '../../../src/shared/domain/errors';
import { FindDepartmentAgents } from '../../../src/department/domain/services/department-agents-find';
import { CreateDepartment } from '../../../src/department/domain/services/department-create';
import { CreateDepartmentCommand } from '../../../src/department/application/commands/create-department.command';
import { SetDepartmentMembersCommand } from '../../../src/department/application/commands/set-department-members.command';
import { ListDepartmentsQuery } from '../../../src/department/application/queries/list-departments.query';
import { Team } from '../../../src/team/domain/entities/team';
import { TeamMember } from '../../../src/team/domain/entities/team-member';
import { WorkspaceMember } from '../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../src/workspace/domain/enums/workspace-role.enum';
import { EnsureWorkspacePermission } from '../../../src/workspace/domain/services/workspace-ensure-permission';
import { EntityNotFoundError } from '../../../src/shared/domain/errors';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';
import { MockDepartmentMemberRepository, MockDepartmentRepository, MockDepartmentTeamRepository } from '../../mocks/mock-department.repository';
import { MockTeamMemberRepository, MockTeamRepository } from '../../mocks/mock-team.repository';
import { MockWorkspaceMemberRepository } from '../../mocks/mock-workspace-member.repository';

const WS = 'ws-1';

describe('Department teams', () => {
  let departments: MockDepartmentRepository;
  let deptMembers: MockDepartmentMemberRepository;
  let deptTeams: MockDepartmentTeamRepository;
  let teams: MockTeamRepository;
  let teamMembers: MockTeamMemberRepository;
  let wsMembers: MockWorkspaceMemberRepository;
  let setTeams: SetDepartmentTeams;
  let setMembers: SetDepartmentMembers;

  const teamsOf = async (departmentId: string) => (await deptTeams.findByDepartmentId(departmentId)).map((l) => l.teamId).sort();

  beforeEach(() => {
    departments = new MockDepartmentRepository();
    deptMembers = new MockDepartmentMemberRepository();
    deptTeams = new MockDepartmentTeamRepository();
    teams = new MockTeamRepository();
    teamMembers = new MockTeamMemberRepository();
    wsMembers = new MockWorkspaceMemberRepository();
    setTeams = new SetDepartmentTeams(new FakeIdGenerator('dt'), deptTeams, departments, teams);
    setMembers = new SetDepartmentMembers(new FakeIdGenerator('dm'), deptMembers, departments, wsMembers);
    departments.departments.push(new Department({ id: 'd1', name: 'Support', description: null, workspaceId: WS }));
    teams.teams.push(new Team({ id: 'l1', name: 'Level 1', description: null, workspaceId: WS }));
    teams.teams.push(new Team({ id: 'night', name: 'Night shift', description: null, workspaceId: WS }));
    teams.teams.push(new Team({ id: 'other', name: 'Elsewhere', description: null, workspaceId: 'ws-2' }));
    for (const [userId, role] of [['admin', WorkspaceRole.ADMIN], ['agent', WorkspaceRole.AGENT]] as const) {
      wsMembers.seed(new WorkspaceMember({ id: `m-${userId}`, workspaceId: WS, userId, role }));
    }
  });

  it('replaces the teams with a list, and refuses a team of another workspace writing nothing', async () => {
    await deptTeams.create(new DepartmentTeam({ id: 'x', departmentId: 'd1', teamId: 'night' }));
    expect(await setTeams.execute({ departmentId: 'd1', workspaceId: WS, teamIds: ['l1', 'l1'] })).toEqual({ added: ['l1'], removed: ['night'] });
    await expect(setTeams.execute({ departmentId: 'd1', workspaceId: WS, teamIds: ['night', 'other'] })).rejects.toThrow(EntityNotFoundError);
    expect(await teamsOf('d1')).toEqual(['l1']);
  });

  it('a team can be in several departments', async () => {
    departments.departments.push(new Department({ id: 'd2', name: 'Billing', description: null, workspaceId: WS }));
    await setTeams.execute({ departmentId: 'd1', workspaceId: WS, teamIds: ['night'] });
    await setTeams.execute({ departmentId: 'd2', workspaceId: WS, teamIds: ['night'] });
    expect((await deptTeams.findByTeamId('night')).map((l) => l.departmentId).sort()).toEqual(['d1', 'd2']);
  });

  it('its agents are the direct ones plus those of its teams, each once', async () => {
    await deptMembers.create(new DepartmentMember({ id: 'a', departmentId: 'd1', userId: 'agent' }));
    await deptTeams.create(new DepartmentTeam({ id: 'x', departmentId: 'd1', teamId: 'l1' }));
    await teamMembers.create(new TeamMember({ id: 't1', teamId: 'l1', userId: 'agent' }));
    await teamMembers.create(new TeamMember({ id: 't2', teamId: 'l1', userId: 'admin' }));
    expect((await new FindDepartmentAgents(deptMembers, deptTeams, teamMembers).execute('d1')).sort()).toEqual(['admin', 'agent']);
  });

  it('setting the agents leaves its teams alone unless they are sent too, and a bad team changes nothing', async () => {
    await deptTeams.create(new DepartmentTeam({ id: 'x', departmentId: 'd1', teamId: 'l1' }));
    const command = new SetDepartmentMembersCommand(setMembers, new EnsureWorkspacePermission(wsMembers), setTeams);
    const asAdmin = { departmentId: 'd1', workspaceId: WS, currentUserId: 'admin', isSystemAdmin: false };
    expect((await command.execute({ ...asAdmin, userIds: ['agent'] })).teams).toEqual({ added: [], removed: [] });
    expect(await teamsOf('d1')).toEqual(['l1']);

    await expect(command.execute({ ...asAdmin, userIds: [], teamIds: ['other'] })).rejects.toThrow(EntityNotFoundError);
    expect((await deptMembers.findByDepartmentId('d1')).map((m) => m.userId)).toEqual(['agent']);

    const change = await command.execute({ ...asAdmin, userIds: [], teamIds: ['night'] });
    expect(change).toEqual({ added: [], removed: ['agent'], teams: { added: ['night'], removed: ['l1'] } });
  });

  it('creates a department with its teams', async () => {
    const command = new CreateDepartmentCommand(
      new CreateDepartment(new FakeIdGenerator('dep'), departments), new EnsureWorkspacePermission(wsMembers), setMembers, setTeams,
    );
    const created = await command.execute({ name: 'Servers', description: null, memberTeamIds: ['l1'], workspaceId: WS, userId: 'admin', isSystemAdmin: false });
    expect(created.memberTeamIds).toEqual(['l1']);
    expect(await teamsOf(created.id)).toEqual(['l1']);
  });

  it('the list shows its teams, and a team agent counts as one of the department', async () => {
    await deptTeams.create(new DepartmentTeam({ id: 'x', departmentId: 'd1', teamId: 'l1' }));
    await teamMembers.create(new TeamMember({ id: 't1', teamId: 'l1', userId: 'agent' }));
    const query = new ListDepartmentsQuery(departments, deptMembers, new EnsureWorkspacePermission(wsMembers), undefined,
      { links: deptTeams, teams, teamMembers });
    const [asAgent] = await query.execute({ workspaceId: WS, userId: 'agent', isSystemAdmin: false });
    expect(asAgent).toMatchObject({ memberCount: 0, isMember: true, teams: [{ id: 'l1', name: 'Level 1', memberCount: 1 }] });
    const [asAdmin] = await query.execute({ workspaceId: WS, userId: 'admin', isSystemAdmin: false });
    expect(asAdmin.isMember).toBe(false);
  });

  it('counts in each of its teams only who is still staff: a team of contacts attends nothing', async () => {
    await deptTeams.create(new DepartmentTeam({ id: 'x', departmentId: 'd1', teamId: 'l1' }));
    await teamMembers.create(new TeamMember({ id: 't1', teamId: 'l1', userId: 'agent' }));
    await teamMembers.create(new TeamMember({ id: 't2', teamId: 'l1', userId: 'became-contact' }));
    wsMembers.seed(new WorkspaceMember({ id: 'm-bc', workspaceId: WS, userId: 'became-contact', role: WorkspaceRole.USER }));
    const readers = { summarize: { execute: async () => new Map() } as any, workspaceMembers: wsMembers };
    const query = new ListDepartmentsQuery(departments, deptMembers, new EnsureWorkspacePermission(wsMembers), readers,
      { links: deptTeams, teams, teamMembers });
    const [dept] = await query.execute({ workspaceId: WS, userId: 'admin', isSystemAdmin: false });
    expect(dept.teams).toEqual([{ id: 'l1', name: 'Level 1', memberCount: 2, agentCount: 1 }]);
  });

  describe('from the team\'s side', () => {
    const setFromTeam = () => new SetTeamDepartments(new FakeIdGenerator('dt'), deptTeams, departments, teams);
    const linksOf = async (teamId: string) => (await deptTeams.findByTeamId(teamId)).map((l) => l.departmentId).sort();

    it('puts the team in the departments of the list and takes it out of the rest', async () => {
      departments.departments.push(new Department({ id: 'd2', name: 'Sales', description: null, workspaceId: WS }));
      await deptTeams.create(new DepartmentTeam({ id: 'x', departmentId: 'd1', teamId: 'l1' }));
      const change = await setFromTeam().execute({ teamId: 'l1', workspaceId: WS, departmentIds: ['d2'] });
      expect(change).toEqual({ added: ['d2'], removed: ['d1'] });
      expect(await linksOf('l1')).toEqual(['d2']);
    });

    it('refuses a department or a team of another workspace, writing nothing', async () => {
      departments.departments.push(new Department({ id: 'far', name: 'Far', description: null, workspaceId: 'ws-2' }));
      await expect(setFromTeam().execute({ teamId: 'l1', workspaceId: WS, departmentIds: ['d1', 'far'] })).rejects.toThrow(EntityNotFoundError);
      await expect(setFromTeam().execute({ teamId: 'other', workspaceId: WS, departmentIds: ['d1'] })).rejects.toThrow(EntityNotFoundError);
      expect(await linksOf('l1')).toEqual([]);
    });

    it('is for whoever manages departments', async () => {
      const command = new SetTeamDepartmentsCommand(setFromTeam(), new EnsureWorkspacePermission(wsMembers));
      await expect(command.execute({ teamId: 'l1', departmentIds: ['d1'], workspaceId: WS, currentUserId: 'agent', isSystemAdmin: false })).rejects.toThrow(AccessDeniedError);
      expect(await command.execute({ teamId: 'l1', departmentIds: ['d1'], workspaceId: WS, currentUserId: 'admin', isSystemAdmin: false })).toEqual({ added: ['d1'], removed: [] });
    });
  });
});
