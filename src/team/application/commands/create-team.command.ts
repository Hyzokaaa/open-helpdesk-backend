import { Command } from '../../../shared/domain/command';
import { CreateTeam } from '../../domain/services/team-create';
import { SetTeamMembers } from '../../domain/services/team-members-set';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../workspace/domain/permissions';

interface Props {
  name: string;
  description: string | null;
  /** The agents it starts with; each is checked before the team is created. */
  memberUserIds?: string[];
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
}

export interface CreateTeamResponse {
  id: string;
  name: string;
  description: string | null;
  memberUserIds: string[];
}

export class CreateTeamCommand implements Command<Props, CreateTeamResponse> {
  constructor(
    private readonly createTeam: CreateTeam,
    private readonly ensurePermission: EnsureWorkspacePermission,
    private readonly setMembers?: SetTeamMembers,
  ) {}

  async execute(props: Props): Promise<CreateTeamResponse> {
    await this.ensurePermission.execute({
      workspaceId: props.workspaceId,
      userId: props.userId,
      permission: PERMISSIONS.TEAM_MANAGE,
      isSystemAdmin: props.isSystemAdmin,
    });

    const memberUserIds = props.memberUserIds?.length && this.setMembers
      ? await this.setMembers.ensureEligible(props.workspaceId, props.memberUserIds)
      : [];

    const team = await this.createTeam.execute({
      name: props.name,
      description: props.description,
      workspaceId: props.workspaceId,
    });
    if (memberUserIds.length && this.setMembers) {
      await this.setMembers.execute({ teamId: team.getId(), workspaceId: props.workspaceId, userIds: memberUserIds });
    }

    return { id: team.getId(), name: team.name, description: team.description, memberUserIds };
  }
}
