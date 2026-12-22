import { DepartmentMemberRepository } from '../repositories/department-member.repository';
import { DepartmentTeamRepository } from '../repositories/department-team.repository';
import { TeamMemberRepository } from '../../../team/domain/repositories/team-member.repository';

/** A department's agents: the ones in it directly and those of its teams, each once. */
export class FindDepartmentAgents {
  constructor(
    private readonly members: DepartmentMemberRepository,
    private readonly teams: DepartmentTeamRepository,
    private readonly teamMembers: TeamMemberRepository,
  ) {}

  async execute(departmentId: string): Promise<string[]> {
    const ids = new Set((await this.members.findByDepartmentId(departmentId)).map((m) => m.userId));
    for (const link of await this.teams.findByDepartmentId(departmentId)) {
      for (const member of await this.teamMembers.findByTeamId(link.teamId)) ids.add(member.userId);
    }
    return [...ids];
  }
}
