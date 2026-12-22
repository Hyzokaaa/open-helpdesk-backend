import { Command } from '../../../shared/domain/command';
import { RemoveTeamMember } from '../../domain/services/team-member-remove';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../workspace/domain/permissions';

interface Props {
  teamId: string;
  userId: string;
  workspaceId: string;
  currentUserId: string;
  isSystemAdmin: boolean;
}

export class RemoveTeamMemberCommand implements Command<Props, void> {
  constructor(
    private readonly removeMember: RemoveTeamMember,
    private readonly ensurePermission: EnsureWorkspacePermission,
  ) {}

  async execute(props: Props): Promise<void> {
    await this.ensurePermission.execute({
      workspaceId: props.workspaceId,
      userId: props.currentUserId,
      permission: PERMISSIONS.TEAM_MANAGE,
      isSystemAdmin: props.isSystemAdmin,
    });

    await this.removeMember.execute({
      teamId: props.teamId,
      userId: props.userId,
      workspaceId: props.workspaceId,
    });
  }
}
