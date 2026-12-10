import { User } from '../../../user/domain/entities/user';
import { UserRepository } from '../../../user/domain/repositories/user.repository';
import { WorkspaceMemberRepository } from '../../../workspace/domain/repositories/workspace-member.repository';
import { WorkspaceRole } from '../../../workspace/domain/enums/workspace-role.enum';

interface Props {
  users: User[];
  /** Who did it; none when nobody did (a rule, the system). */
  actorId: string | null | undefined;
  workspaceId: string;
}

/**
 * The people a notice goes to, with whoever did it among them when they are on the team (an admin,
 * supervisor or agent, or a system admin from outside): the dispatch then tells them only on the
 * channels where their "my own actions" switch is on. A customer never hears of their own reply.
 */
export class AddTeamActor {
  constructor(
    private readonly memberRepository: WorkspaceMemberRepository,
    private readonly userRepository: UserRepository,
  ) {}

  async execute(props: Props): Promise<User[]> {
    const others = props.users.filter((u) => u.getId() !== props.actorId);
    if (!props.actorId) return others;
    const actor = props.users.find((u) => u.getId() === props.actorId) ?? (await this.userRepository.findById(props.actorId));
    if (!actor || !actor.isActive || !(await this.isTeam(props.workspaceId, actor))) return others;
    return [...others, actor];
  }

  private async isTeam(workspaceId: string, user: User): Promise<boolean> {
    const member = await this.memberRepository.findByWorkspaceAndUser(workspaceId, user.getId());
    return member ? member.role !== WorkspaceRole.USER : user.isSystemAdmin;
  }
}
