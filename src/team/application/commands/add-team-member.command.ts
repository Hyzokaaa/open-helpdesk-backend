import { Command } from '../../../shared/domain/command';
import { AddTeamMember } from '../../domain/services/team-member-add';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../workspace/domain/permissions';

interface Props {
  teamId: string;
  userId: string;
  workspaceId: string;
  currentUserId: string;
  isSystemAdmin: boolean;
}

export interface AddTeamMemberResponse {
  id: string;
  teamId: string;
  userId: string;
}

export class AddTeamMemberCommand implements Command<Props, AddTeamMemberResponse> {
  constructor(
    private readonly addMember: AddTeamMember,
    private readonly ensurePermission: EnsureWorkspacePermission,
  ) {}

  async execute(props: Props): Promise<AddTeamMemberResponse> {
    await this.ensurePermission.execute({
      workspaceId: props.workspaceId,
      userId: props.currentUserId,
      permission: PERMISSIONS.TEAM_MANAGE,
      isSystemAdmin: props.isSystemAdmin,
    });

    const member = await this.addMember.execute({
      teamId: props.teamId,
      userId: props.userId,
      workspaceId: props.workspaceId,
    });

    return { id: member.getId(), teamId: member.teamId, userId: member.userId };
  }
}
