import { DepartmentTeam } from '../entities/department-team';

export interface DepartmentTeamRepository {
  create(link: DepartmentTeam): Promise<void>;
  delete(departmentId: string, teamId: string): Promise<void>;
  /** Its teams, deleted ones left out. */
  findByDepartmentId(departmentId: string): Promise<DepartmentTeam[]>;
  findByTeamId(teamId: string): Promise<DepartmentTeam[]>;
}
