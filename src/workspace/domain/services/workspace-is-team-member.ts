import { UserRepository } from '../../../user/domain/repositories/user.repository';
import { WorkspaceRole } from '../enums/workspace-role.enum';
import { WorkspaceMemberRepository } from '../repositories/workspace-member.repository';

const TEAM_ROLES = new Set<WorkspaceRole>([WorkspaceRole.ADMIN, WorkspaceRole.SUPERVISOR, WorkspaceRole.AGENT]);

/**
 * Whether somebody answers for the workspace: an admin, supervisor or agent of it, or a system
 * admin, who need not be a member and is never a customer. Everyone else (members with the user
 * role, people who are not members, as email senders are) is a customer.
 */
export class IsWorkspaceTeamMember {
  constructor(
    private readonly memberRepository: WorkspaceMemberRepository,
    private readonly userRepository: UserRepository,
  ) {}

  async execute(props: { workspaceId: string; userId: string }): Promise<boolean> {
    const member = await this.memberRepository.findByWorkspaceAndUser(props.workspaceId, props.userId);
    if (member) return TEAM_ROLES.has(member.role);
    const user = await this.userRepository.findById(props.userId);
    return !!user?.isSystemAdmin;
  }
}
