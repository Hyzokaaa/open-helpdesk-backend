import { ConflictError, DomainValidationError } from '../../../shared/domain/errors';
import { UserRepository } from '../../../user/domain/repositories/user.repository';
import { User } from '../../../user/domain/entities/user';
import { WorkspaceMemberRepository } from '../repositories/workspace-member.repository';
import { EnsureWorkspaceManagesMember } from './workspace-member-ensure-managed';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface Props {
  workspaceId: string;
  userId: string;
  email: string;
  /** Who asks is an installation admin: the rule does not stop them. */
  actorIsSystemAdmin?: boolean;
}

/**
 * A workspace's admin changes a member's sign-in email, under the same rule as their preferences:
 * the workspace is the one place they belong to and they hold no authority anywhere. The address
 * must be free. Telling the old address and closing their sessions is the command's part.
 */
export class ChangeMemberLoginEmail {
  constructor(
    private readonly members: WorkspaceMemberRepository,
    private readonly users: UserRepository,
  ) {}

  async execute(props: Props): Promise<{ user: User; before: string } | null> {
    const email = props.email.trim().toLowerCase();
    if (!EMAIL.test(email) || email.length > 254) throw new DomainValidationError('Enter a valid email address');

    const user = await new EnsureWorkspaceManagesMember(this.members, this.users).execute(props);

    const before = user.email;
    if (before.toLowerCase() === email) return null;
    const taken = await this.users.findByEmail(email);
    if (taken && taken.getId() !== user.getId()) throw new ConflictError('Email already in use');

    user.email = email;
    await this.users.update(user);
    return { user, before };
  }
}
