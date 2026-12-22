import { Command } from '../../../shared/domain/command';
import { UpdateTeam } from '../../domain/services/team-update';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../workspace/domain/permissions';

interface Props {
  id: string;
  name?: string;
  description?: string | null;
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
}

export interface UpdateTeamResponse {
  id: string;
  name: string;
  description: string | null;
}

export class UpdateTeamCommand implements Command<Props, UpdateTeamResponse> {
  constructor(
    private readonly updateTeam: UpdateTeam,
    private readonly ensurePermission: EnsureWorkspacePermission,
  ) {}

  async execute(props: Props): Promise<UpdateTeamResponse> {
    await this.ensurePermission.execute({
      workspaceId: props.workspaceId,
      userId: props.userId,
      permission: PERMISSIONS.TEAM_MANAGE,
      isSystemAdmin: props.isSystemAdmin,
    });

    const team = await this.updateTeam.execute({
      id: props.id,
      workspaceId: props.workspaceId,
      name: props.name,
      description: props.description,
    });

    return { id: team.getId(), name: team.name, description: team.description };
  }
}
