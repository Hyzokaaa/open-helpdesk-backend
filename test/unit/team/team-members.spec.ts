import { Team } from '../../../src/team/domain/entities/team';
import { TeamMember } from '../../../src/team/domain/entities/team-member';
import { SetTeamMembers } from '../../../src/team/domain/services/team-members-set';
import { AddTeamMember } from '../../../src/team/domain/services/team-member-add';
import { CreateTeam } from '../../../src/team/domain/services/team-create';
import { CreateTeamCommand } from '../../../src/team/application/commands/create-team.command';
import { SetTeamMembersCommand } from '../../../src/team/application/commands/set-team-members.command';
import { ListTeamsQuery } from '../../../src/team/application/queries/list-teams.query';
import { SummarizeUsersWithPhoto } from '../../../src/user/domain/services/user-summarize-with-photo';
import { WorkspaceMember } from '../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../src/workspace/domain/enums/workspace-role.enum';
import { EnsureWorkspacePermission } from '../../../src/workspace/domain/services/workspace-ensure-permission';
import { AccessDeniedError, ConflictError, DomainValidationError, EntityNotFoundError } from '../../../src/shared/domain/errors';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';
import { MockTeamMemberRepository, MockTeamRepository } from '../../mocks/mock-team.repository';
import { MockWorkspaceMemberRepository } from '../../mocks/mock-workspace-member.repository';

const WS = 'ws-1';

describe('Team agents', () => {
  let teams: MockTeamRepository;
  let teamMembers: MockTeamMemberRepository;
  let wsMembers: MockWorkspaceMemberRepository;
  let setMembers: SetTeamMembers;

  const member = (userId: string, role: WorkspaceRole, workspaceId = WS) =>
    wsMembers.seed(new WorkspaceMember({ id: `m-${userId}`, workspaceId, userId, role }));
  const agentsOf = async (teamId: string) => (await teamMembers.findByTeamId(teamId)).map((m) => m.userId).sort();

  beforeEach(() => {
    teams = new MockTeamRepository();
    teamMembers = new MockTeamMemberRepository();
    wsMembers = new MockWorkspaceMemberRepository();
    setMembers = new SetTeamMembers(new FakeIdGenerator('dm'), teamMembers, teams, wsMembers);
    teams.teams.push(new Team({ id: 'd1', name: 'Support', description: null, workspaceId: WS }));
    member('admin', WorkspaceRole.ADMIN);
    member('sup', WorkspaceRole.SUPERVISOR);
    member('agent', WorkspaceRole.AGENT);
    member('agent2', WorkspaceRole.AGENT);
    member('customer', WorkspaceRole.USER);
    member('outsider', WorkspaceRole.AGENT, 'ws-2');
  });

  it('replaces the list: adds who is missing and takes out who is no longer there', async () => {
    await teamMembers.create(new TeamMember({ id: 'x1', teamId: 'd1', userId: 'agent' }));
    const change = await setMembers.execute({ teamId: 'd1', workspaceId: WS, userIds: ['sup', 'agent2', 'agent2'] });
    expect(change).toEqual({ added: ['sup', 'agent2'], removed: ['agent'] });
    expect(await agentsOf('d1')).toEqual(['agent2', 'sup']);
    // Sending the same list again changes nothing
    expect(await setMembers.execute({ teamId: 'd1', workspaceId: WS, userIds: ['sup', 'agent2'] })).toEqual({ added: [], removed: [] });
  });

  it('refuses the User role and people of other workspaces, and then writes nothing', async () => {
    await expect(setMembers.execute({ teamId: 'd1', workspaceId: WS, userIds: ['agent', 'customer'] })).rejects.toThrow(DomainValidationError);
    await expect(setMembers.execute({ teamId: 'd1', workspaceId: WS, userIds: ['agent', 'outsider'] })).rejects.toThrow(EntityNotFoundError);
    expect(await agentsOf('d1')).toEqual([]);
  });

  it('keeps someone already in it whose role changed since, until taken out', async () => {
    await teamMembers.create(new TeamMember({ id: 'x1', teamId: 'd1', userId: 'customer' }));
    expect(await setMembers.execute({ teamId: 'd1', workspaceId: WS, userIds: ['customer', 'agent'] })).toEqual({ added: ['agent'], removed: [] });
  });

  it('does not touch a team of another workspace', async () => {
    await expect(setMembers.execute({ teamId: 'd1', workspaceId: 'ws-2', userIds: [] })).rejects.toThrow(EntityNotFoundError);
  });

  it('only those who manage teams can change the agents', async () => {
    const command = new SetTeamMembersCommand(setMembers, new EnsureWorkspacePermission(wsMembers));
    await expect(command.execute({ teamId: 'd1', userIds: ['agent'], workspaceId: WS, currentUserId: 'agent', isSystemAdmin: false }))
      .rejects.toThrow(AccessDeniedError);
    await command.execute({ teamId: 'd1', userIds: ['agent'], workspaceId: WS, currentUserId: 'admin', isSystemAdmin: false });
    expect(await agentsOf('d1')).toEqual(['agent']);
  });

  it('creates a team with its agents, or not at all when one cannot be in it', async () => {
    const command = new CreateTeamCommand(
      new CreateTeam(new FakeIdGenerator('dep'), teams), new EnsureWorkspacePermission(wsMembers), setMembers,
    );
    const created = await command.execute({ name: 'Servers', description: null, memberUserIds: ['agent', 'sup'], workspaceId: WS, userId: 'admin', isSystemAdmin: false });
    expect(created.memberUserIds).toEqual(['agent', 'sup']);
    expect(await agentsOf(created.id)).toEqual(['agent', 'sup']);

    const before = teams.teams.length;
    await expect(command.execute({ name: 'Bad', description: null, memberUserIds: ['customer'], workspaceId: WS, userId: 'admin', isSystemAdmin: false }))
      .rejects.toThrow(DomainValidationError);
    expect(teams.teams.length).toBe(before);
  });

  it('adding one at a time also refuses the User role and a repeat', async () => {
    const add = new AddTeamMember(new FakeIdGenerator('dm'), teamMembers, teams, wsMembers);
    await add.execute({ teamId: 'd1', userId: 'agent', workspaceId: WS });
    await expect(add.execute({ teamId: 'd1', userId: 'agent', workspaceId: WS })).rejects.toThrow(ConflictError);
    await expect(add.execute({ teamId: 'd1', userId: 'customer', workspaceId: WS })).rejects.toThrow(DomainValidationError);
  });

  it('the list says who is in each team and whether the caller is', async () => {
    await teamMembers.create(new TeamMember({ id: 'x1', teamId: 'd1', userId: 'agent' }));
    const query = new ListTeamsQuery(teams, teamMembers, new EnsureWorkspacePermission(wsMembers), agentReaders());
    const [asAgent] = await query.execute({ workspaceId: WS, userId: 'agent', isSystemAdmin: false });
    expect(asAgent).toMatchObject({
      memberCount: 1, agentCount: 1, isMember: true,
      members: [{ userId: 'agent', firstName: 'AGENT', lastName: 'X', avatarUrl: 'signed:photo-agent', role: WorkspaceRole.AGENT }],
    });
    const [asAdmin] = await query.execute({ workspaceId: WS, userId: 'admin', isSystemAdmin: false });
    expect(asAdmin.isMember).toBe(false);
  });

  it('names each agent once with their role now, and says who left the workspace', async () => {
    teams.teams.push(new Team({ id: 'd2', name: 'Sales', description: null, workspaceId: WS }));
    await teamMembers.create(new TeamMember({ id: 'x1', teamId: 'd1', userId: 'agent' }));
    await teamMembers.create(new TeamMember({ id: 'x2', teamId: 'd2', userId: 'agent' }));
    await teamMembers.create(new TeamMember({ id: 'x3', teamId: 'd2', userId: 'gone' }));
    const readers = agentReaders();
    const list = await new ListTeamsQuery(teams, teamMembers, new EnsureWorkspacePermission(wsMembers), readers)
      .execute({ workspaceId: WS, userId: 'admin', isSystemAdmin: false });
    expect(readers.lookups).toEqual([['agent', 'gone']]);
    expect(list.find((d) => d.id === 'd2')!.members).toEqual([
      expect.objectContaining({ userId: 'agent', role: WorkspaceRole.AGENT }),
      expect.objectContaining({ userId: 'gone', role: null }),
    ]);
    // Who left the workspace is still in the team but works nothing: only the staff counts
    expect(list.find((d) => d.id === 'd2')).toMatchObject({ memberCount: 2, agentCount: 1 });
  });

  /** Names from the user ids, a photo for each, and the lookups made. */
  const agentReaders = () => {
    const lookups: string[][] = [];
    const users = {
      findByIds: async (ids: string[]) => {
        lookups.push(ids);
        return ids.map((id) => ({ getId: () => id, firstName: id.toUpperCase(), lastName: 'X', avatarKey: `photo-${id}` }));
      },
    };
    const storage = { getPresignedUrl: async (key: string) => `signed:${key}` };
    return { summarize: new SummarizeUsersWithPhoto(users as never, storage as never), workspaceMembers: wsMembers, lookups };
  };
});
