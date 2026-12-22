import { Command } from '../../../shared/domain/command';
import { SetTeamDepartments, TeamDepartmentsChange } from '../../domain/services/department-teams-of-team-set';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../workspace/domain/permissions';

interface Props {
  teamId: string;
  departmentIds: string[];
  workspaceId: string;
  currentUserId: string;
  isSystemAdmin: boolean;
}

/** Puts a team in departments from its own page: whoever manages departments decides. */
export class SetTeamDepartmentsCommand implements Command<Props, TeamDepartmentsChange> {
  constructor(
    private readonly setDepartments: SetTeamDepartments,
    private readonly ensurePermission: EnsureWorkspacePermission,
  ) {}

  async execute(props: Props): Promise<TeamDepartmentsChange> {
    await this.ensurePermission.execute({
      workspaceId: props.workspaceId,
      userId: props.currentUserId,
      permission: PERMISSIONS.DEPARTMENT_MANAGE,
      isSystemAdmin: props.isSystemAdmin,
    });
    return this.setDepartments.execute({ teamId: props.teamId, workspaceId: props.workspaceId, departmentIds: props.departmentIds });
  }
}
