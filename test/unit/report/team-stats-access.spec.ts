import { GetTeamStatsQuery } from '../../../src/report/application/queries/get-team-stats.query';
import { EnsureWorkspacePermission } from '../../../src/workspace/domain/services/workspace-ensure-permission';
import { WorkspaceMember } from '../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../src/workspace/domain/enums/workspace-role.enum';
import { Team } from '../../../src/team/domain/entities/team';
import { TeamMember } from '../../../src/team/domain/entities/team-member';
import { AccessDeniedError, EntityNotFoundError } from '../../../src/shared/domain/errors';
import { MockTeamMemberRepository, MockTeamRepository } from '../../mocks/mock-team.repository';
import { MockWorkspaceMemberRepository } from '../../mocks/mock-workspace-member.repository';

describe('Who sees a team\'s statistics', () => {
  let query: GetTeamStatsQuery;
  const sql: { text: string; params: unknown[] }[] = [];

  beforeEach(async () => {
    sql.length = 0;
    const members = new MockWorkspaceMemberRepository();
    for (const [userId, role] of [['sup', WorkspaceRole.SUPERVISOR], ['ana', WorkspaceRole.AGENT], ['bob', WorkspaceRole.AGENT], ['cus', WorkspaceRole.USER]] as const) {
      members.seed(new WorkspaceMember({ id: `m-${userId}`, workspaceId: 'ws-1', userId, role }));
    }
    const teams = new MockTeamRepository();
    teams.teams.push(new Team({ id: 'l1', name: 'Level 1', description: null, workspaceId: 'ws-1' }));
    teams.teams.push(new Team({ id: 'far', name: 'Far', description: null, workspaceId: 'ws-2' }));
    const teamMembers = new MockTeamMemberRepository();
    await teamMembers.create(new TeamMember({ id: 'tm', teamId: 'l1', userId: 'ana' }));
    const dataSource = { query: async (text: string, params: unknown[]) => { sql.push({ text, params }); return [{ count: '0', avg_hours: null, score: null, total: '0' }]; } } as any;
    query = new GetTeamStatsQuery(dataSource, new EnsureWorkspacePermission(members), teams, teamMembers);
  });

  const as = (requesterId: string, teamId = 'l1') => query.execute({ workspaceId: 'ws-1', requesterId, teamId, isSystemAdmin: false, dateFrom: null, dateTo: null });

  it('whoever sees reports, and the team\'s own agents', async () => {
    expect((await as('sup')).team).toEqual({ id: 'l1', name: 'Level 1', description: null });
    expect((await as('ana')).overview.totalAssigned).toBe(0);
  });

  it('not another agent, nor a customer', async () => {
    await expect(as('bob')).rejects.toThrow(AccessDeniedError);
    await expect(as('cus')).rejects.toThrow(AccessDeniedError);
  });

  it('a team of another workspace is not found', async () => {
    await expect(as('sup', 'far')).rejects.toThrow(EntityNotFoundError);
  });

  it('counts only the tickets assigned to the team', async () => {
    await as('sup');
    expect(sql.every((q) => q.params[1] === 'l1' && q.text.includes('ta."teamId" = $2'))).toBe(true);
  });
});
