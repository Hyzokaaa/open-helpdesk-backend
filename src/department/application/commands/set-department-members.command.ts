import { Command } from '../../../shared/domain/command';
import { DepartmentMembersChange, SetDepartmentMembers } from '../../domain/services/department-members-set';
import { DepartmentTeamsChange, SetDepartmentTeams } from '../../domain/services/department-teams-set';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../workspace/domain/permissions';

interface Props {
  departmentId: string;
  userIds: string[];
  /** Left out, its teams stay as they are. */
  teamIds?: string[];
  workspaceId: string;
  currentUserId: string;
  isSystemAdmin: boolean;
}

export interface DepartmentMembersAndTeamsChange extends DepartmentMembersChange {
  teams: DepartmentTeamsChange;
}

export class SetDepartmentMembersCommand implements Command<Props, DepartmentMembersAndTeamsChange> {
  constructor(
    private readonly setMembers: SetDepartmentMembers,
    private readonly ensurePermission: EnsureWorkspacePermission,
    private readonly setTeams?: SetDepartmentTeams,
  ) {}

  async execute(props: Props): Promise<DepartmentMembersAndTeamsChange> {
    await this.ensurePermission.execute({
      workspaceId: props.workspaceId,
      userId: props.currentUserId,
      permission: PERMISSIONS.DEPARTMENT_MANAGE,
      isSystemAdmin: props.isSystemAdmin,
    });

    // Teams checked first: a bad team id changes nothing
    if (props.teamIds && this.setTeams) await this.setTeams.ensureEligible(props.workspaceId, props.teamIds);
    const members = await this.setMembers.execute({
      departmentId: props.departmentId,
      workspaceId: props.workspaceId,
      userIds: props.userIds,
    });
    const teams = props.teamIds && this.setTeams
      ? await this.setTeams.execute({ departmentId: props.departmentId, workspaceId: props.workspaceId, teamIds: props.teamIds })
      : { added: [], removed: [] };
    return { ...members, teams };
  }
}
