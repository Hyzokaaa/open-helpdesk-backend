import { TeamMemberRepository } from '../repositories/team-member.repository';
import { TeamRepository } from '../repositories/team.repository';
import { EntityNotFoundError } from '../../../shared/domain/errors';

interface RemoveTeamMemberProps {
  teamId: string;
  userId: string;
  workspaceId: string;
}

export class RemoveTeamMember {
  constructor(
    private readonly repository: TeamMemberRepository,
    private readonly teamRepository: TeamRepository,
  ) {}

  async execute(props: RemoveTeamMemberProps): Promise<void> {
    const team = await this.teamRepository.findById(props.teamId);
    if (!team || team.workspaceId !== props.workspaceId) {
      throw new EntityNotFoundError('Team not found');
    }
    await this.repository.delete(props.teamId, props.userId);
  }
}
