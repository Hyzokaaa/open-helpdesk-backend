import { IdGenerator } from '../../../shared/domain/id-generator';
import { EntityNotFoundError } from '../../../shared/domain/errors';
import { DepartmentTeam } from '../entities/department-team';
import { DepartmentTeamRepository } from '../repositories/department-team.repository';
import { DepartmentRepository } from '../repositories/department.repository';
import { TeamRepository } from '../../../team/domain/repositories/team.repository';

interface SetDepartmentTeamsProps {
  departmentId: string;
  /** The department and every team must be of this workspace. */
  workspaceId: string;
  /** The whole list of teams the department ends up with. */
  teamIds: string[];
}

export interface DepartmentTeamsChange {
  added: string[];
  removed: string[];
}

/**
 * Replaces the teams of a department with a list, as its agents are: a team in it counts all its
 * agents as the department's. Every team added is checked before anything is written.
 */
export class SetDepartmentTeams {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: DepartmentTeamRepository,
    private readonly departmentRepository: DepartmentRepository,
    private readonly teamRepository: TeamRepository,
  ) {}

  /** The ids without repeats, once each is known to be a team of the workspace. */
  async ensureEligible(workspaceId: string, teamIds: string[]): Promise<string[]> {
    const unique = [...new Set(teamIds)];
    for (const teamId of unique) {
      const team = await this.teamRepository.findById(teamId);
      if (!team || team.workspaceId !== workspaceId) throw new EntityNotFoundError('Team not found');
    }
    return unique;
  }

  async execute(props: SetDepartmentTeamsProps): Promise<DepartmentTeamsChange> {
    const department = await this.departmentRepository.findById(props.departmentId);
    if (!department || department.workspaceId !== props.workspaceId) {
      throw new EntityNotFoundError('Department not found');
    }
    const current = (await this.repository.findByDepartmentId(props.departmentId)).map((l) => l.teamId);
    const wanted = [...new Set(props.teamIds)];
    const added = await this.ensureEligible(props.workspaceId, wanted.filter((id) => !current.includes(id)));
    const removed = current.filter((id) => !wanted.includes(id));
    for (const teamId of added) {
      await this.repository.create(new DepartmentTeam({ id: this.idGenerator.create(), departmentId: props.departmentId, teamId }));
    }
    for (const teamId of removed) {
      await this.repository.delete(props.departmentId, teamId);
    }
    return { added, removed };
  }
}
