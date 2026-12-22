import { EntityNotFoundError } from '../../../shared/domain/errors';
import { Query } from '../../../shared/domain/query';
import { TeamRepository } from '../../domain/repositories/team.repository';
import { TeamMemberRepository } from '../../domain/repositories/team-member.repository';
import { UserRepository } from '../../../user/domain/repositories/user.repository';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../workspace/domain/permissions';

interface Props {
  teamId: string;
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
}

export interface TeamMemberDetail {
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
}

export interface TeamDetailResponse {
  id: string;
  name: string;
  description: string | null;
  members: TeamMemberDetail[];
}

export class GetTeamQuery implements Query<Props, TeamDetailResponse> {
  constructor(
    private readonly teamRepository: TeamRepository,
    private readonly memberRepository: TeamMemberRepository,
    private readonly userRepository: UserRepository,
    private readonly ensurePermission: EnsureWorkspacePermission,
  ) {}

  async execute(props: Props): Promise<TeamDetailResponse> {
    await this.ensurePermission.execute({
      workspaceId: props.workspaceId,
      userId: props.userId,
      permission: PERMISSIONS.TEAM_VIEW,
      isSystemAdmin: props.isSystemAdmin,
    });

    const team = await this.teamRepository.findById(props.teamId);
    if (!team || team.workspaceId !== props.workspaceId) {
      throw new EntityNotFoundError('Team not found');
    }

    const teamMembers = await this.memberRepository.findByTeamId(props.teamId);
    const members: TeamMemberDetail[] = [];

    for (const dm of teamMembers) {
      const user = await this.userRepository.findById(dm.userId);
      if (user) {
        members.push({
          userId: user.getId(),
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
        });
      }
    }

    return {
      id: team.getId(),
      name: team.name,
      description: team.description,
      members,
    };
  }
}
