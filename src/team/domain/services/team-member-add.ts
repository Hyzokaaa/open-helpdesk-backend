import { IdGenerator } from '../../../shared/domain/id-generator';
import { TeamMember } from '../entities/team-member';
import { TeamMemberRepository } from '../repositories/team-member.repository';
import { TeamRepository } from '../repositories/team.repository';
import { WorkspaceMemberRepository } from '../../../workspace/domain/repositories/workspace-member.repository';
import { ConflictError, DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { TEAM_ROLES } from './team-members-set';

interface AddTeamMemberProps {
  teamId: string;
  userId: string;
  /** The team must be of this workspace, and the person a member of it. */
  workspaceId: string;
}

export class AddTeamMember {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: TeamMemberRepository,
    private readonly teamRepository: TeamRepository,
    private readonly workspaceMemberRepository: WorkspaceMemberRepository,
  ) {}

  async execute(props: AddTeamMemberProps): Promise<TeamMember> {
    const team = await this.teamRepository.findById(props.teamId);
    if (!team || team.workspaceId !== props.workspaceId) {
      throw new EntityNotFoundError('Team not found');
    }
    const workspaceMember = await this.workspaceMemberRepository.findByWorkspaceAndUser(props.workspaceId, props.userId);
    if (!workspaceMember) throw new EntityNotFoundError('Member not found');
    if (!TEAM_ROLES.includes(workspaceMember.role)) {
      throw new DomainValidationError('Only admins, supervisors and agents can be in a team');
    }
    const current = await this.repository.findByTeamId(props.teamId);
    if (current.some((m) => m.userId === props.userId)) throw new ConflictError('Already in this team');

    const member = new TeamMember({
      id: this.idGenerator.create(),
      teamId: props.teamId,
      userId: props.userId,
    });

    await this.repository.create(member);
    return member;
  }
}
