import { IdGenerator } from '../../../shared/domain/id-generator';
import { EntityNotFoundError } from '../../../shared/domain/errors';
import { DepartmentTeam } from '../entities/department-team';
import { DepartmentTeamRepository } from '../repositories/department-team.repository';
import { DepartmentRepository } from '../repositories/department.repository';
import { TeamRepository } from '../../../team/domain/repositories/team.repository';

interface SetTeamDepartmentsProps {
  teamId: string;
  /** The team and every department must be of this workspace. */
  workspaceId: string;
  /** The whole list of departments the team ends up in. */
  departmentIds: string[];
}

/** The departments a team was put in and taken out of. */
export interface TeamDepartmentsChange {
  added: string[];
  removed: string[];
}

/**
 * The departments a team is in, set from the team's side: the same links a department's teams
 * are, so either side shows the other. Every department is checked before anything is written.
 */
export class SetTeamDepartments {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: DepartmentTeamRepository,
    private readonly departmentRepository: DepartmentRepository,
    private readonly teamRepository: TeamRepository,
  ) {}

  async execute(props: SetTeamDepartmentsProps): Promise<TeamDepartmentsChange> {
    const team = await this.teamRepository.findById(props.teamId);
    if (!team || team.workspaceId !== props.workspaceId) throw new EntityNotFoundError('Team not found');
    const wanted = [...new Set(props.departmentIds)];
    for (const departmentId of wanted) {
      const department = await this.departmentRepository.findById(departmentId);
      if (!department || department.workspaceId !== props.workspaceId) throw new EntityNotFoundError('Department not found');
    }
    // Links of departments deleted since are not touched: they come back with the department
    const live = new Set((await this.departmentRepository.findByWorkspaceId(props.workspaceId)).map((d) => d.getId()));
    const current = (await this.repository.findByTeamId(props.teamId)).map((l) => l.departmentId).filter((id) => live.has(id));
    const added = wanted.filter((id) => !current.includes(id));
    const removed = current.filter((id) => !wanted.includes(id));
    for (const departmentId of added) {
      await this.repository.create(new DepartmentTeam({ id: this.idGenerator.create(), departmentId, teamId: props.teamId }));
    }
    for (const departmentId of removed) {
      await this.repository.delete(departmentId, props.teamId);
    }
    return { added, removed };
  }
}
