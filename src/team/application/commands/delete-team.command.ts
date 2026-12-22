import { Command } from '../../../shared/domain/command';
import { DeleteTeam } from '../../domain/services/team-delete';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../workspace/domain/permissions';

interface Props {
  id: string;
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
}

export class DeleteTeamCommand implements Command<Props, void> {
  constructor(
    private readonly deleteTeam: DeleteTeam,
    private readonly ensurePermission: EnsureWorkspacePermission,
  ) {}

  async execute(props: Props): Promise<void> {
    await this.ensurePermission.execute({
      workspaceId: props.workspaceId,
      userId: props.userId,
      permission: PERMISSIONS.TEAM_MANAGE,
      isSystemAdmin: props.isSystemAdmin,
    });

    await this.deleteTeam.execute({ id: props.id, workspaceId: props.workspaceId });
  }
}
