import { IdGenerator } from '../../../shared/domain/id-generator';
import { DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { TeamMember } from '../entities/team-member';
import { TeamMemberRepository } from '../repositories/team-member.repository';
import { TeamRepository } from '../repositories/team.repository';
import { WorkspaceMemberRepository } from '../../../workspace/domain/repositories/workspace-member.repository';
import { WorkspaceRole } from '../../../workspace/domain/enums/workspace-role.enum';

/** Who can be in a team: the staff, not the requesters (the User role). */
export const TEAM_ROLES: WorkspaceRole[] = [WorkspaceRole.ADMIN, WorkspaceRole.SUPERVISOR, WorkspaceRole.AGENT];

interface SetTeamMembersProps {
  teamId: string;
  /** The team must be of this workspace, and each person a member of it with a staff role. */
  workspaceId: string;
  /** The whole list of agents the team ends up with. */
  userIds: string[];
}

export interface TeamMembersChange {
  added: string[];
  removed: string[];
}

/**
 * Replaces the agents of a team with a list: adds who is missing and removes who is no
 * longer there. Everyone added is checked before anything is written, so a bad id changes nothing;
 * someone already in it stays even if their role changed since, until they are taken out.
 */
export class SetTeamMembers {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: TeamMemberRepository,
    private readonly teamRepository: TeamRepository,
    private readonly workspaceMemberRepository: WorkspaceMemberRepository,
  ) {}

  /** The ids without repeats, once each is known to be a member of the workspace with a staff role. */
  async ensureEligible(workspaceId: string, userIds: string[]): Promise<string[]> {
    const unique = [...new Set(userIds)];
    for (const userId of unique) {
      const member = await this.workspaceMemberRepository.findByWorkspaceAndUser(workspaceId, userId);
      if (!member) throw new EntityNotFoundError('Member not found');
      if (!TEAM_ROLES.includes(member.role)) {
        throw new DomainValidationError('Only admins, supervisors and agents can be in a team');
      }
    }
    return unique;
  }

  async execute(props: SetTeamMembersProps): Promise<TeamMembersChange> {
    const team = await this.teamRepository.findById(props.teamId);
    if (!team || team.workspaceId !== props.workspaceId) {
      throw new EntityNotFoundError('Team not found');
    }
    const current = (await this.repository.findByTeamId(props.teamId)).map((m) => m.userId);
    const wanted = [...new Set(props.userIds)];
    const added = await this.ensureEligible(props.workspaceId, wanted.filter((id) => !current.includes(id)));
    const removed = current.filter((id) => !wanted.includes(id));
    for (const userId of added) {
      await this.repository.create(new TeamMember({ id: this.idGenerator.create(), teamId: props.teamId, userId }));
    }
    for (const userId of removed) {
      await this.repository.delete(props.teamId, userId);
    }
    return { added, removed };
  }
}
