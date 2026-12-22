import { Command } from '../../../shared/domain/command';
import { TeamMembersChange, SetTeamMembers } from '../../domain/services/team-members-set';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../workspace/domain/permissions';

interface Props {
  teamId: string;
  userIds: string[];
  workspaceId: string;
  currentUserId: string;
  isSystemAdmin: boolean;
}

export class SetTeamMembersCommand implements Command<Props, TeamMembersChange> {
  constructor(
    private readonly setMembers: SetTeamMembers,
    private readonly ensurePermission: EnsureWorkspacePermission,
  ) {}

  async execute(props: Props): Promise<TeamMembersChange> {
    await this.ensurePermission.execute({
      workspaceId: props.workspaceId,
      userId: props.currentUserId,
      permission: PERMISSIONS.TEAM_MANAGE,
      isSystemAdmin: props.isSystemAdmin,
    });

    return this.setMembers.execute({
      teamId: props.teamId,
      workspaceId: props.workspaceId,
      userIds: props.userIds,
    });
  }
}
