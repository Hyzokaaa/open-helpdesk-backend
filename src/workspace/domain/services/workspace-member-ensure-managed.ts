import { AccessDeniedError, EntityNotFoundError } from '../../../shared/domain/errors';
import { User } from '../../../user/domain/entities/user';
import { UserRepository } from '../../../user/domain/repositories/user.repository';
import { WorkspaceMemberRepository } from '../repositories/workspace-member.repository';
import { workspaceManagesPerson } from '../member-preferences-scope';

interface Props {
  workspaceId: string;
  userId: string;
  /** Who asks is an installation admin: the rule does not stop them. */
  actorIsSystemAdmin?: boolean;
}

/**
 * Whether a workspace's admin may change what is the person's own (preferences, notices, login
 * email): only when the workspace is the one place they belong to and they hold no authority
 * anywhere (see workspaceManagesPerson). An installation admin always may. Gives the person back, or throws.
 */
export class EnsureWorkspaceManagesMember {
  constructor(
    private readonly members: WorkspaceMemberRepository,
    private readonly users: UserRepository,
  ) {}

  async execute(props: Props): Promise<User> {
    const memberships = await this.members.findByUserId(props.userId);
    if (!memberships.some((m) => m.workspaceId === props.workspaceId)) throw new EntityNotFoundError('User not found');
    const user = await this.users.findById(props.userId);
    if (!user) throw new EntityNotFoundError('User not found');
    if (!props.actorIsSystemAdmin && !workspaceManagesPerson(memberships, props.workspaceId, user.isSystemAdmin)) {
      throw new AccessDeniedError('This person also has a say elsewhere: only they or a system admin can change this');
    }
    return user;
  }
}
