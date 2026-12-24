import { DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { AccountRepository } from '../../../account/domain/repositories/account.repository';
import { WorkspaceRepository } from '../../../workspace/domain/repositories/workspace.repository';
import { parseSuspensionReason, ReactivateWorkspace, SuspendWorkspace } from '../../../workspace/domain/services/workspace-suspension';
import { User } from '../entities/user';
import { UserRepository } from '../repositories/user.repository';
import { RevokeUserSessions } from './user-sessions-revoke';

interface SuspendUserProps {
  userId: string;
  reason: unknown;
  suspendedById: string;
  now?: Date;
}

/**
 * Suspends an account and, with it, the workspaces it owns: the person cannot sign in, and what
 * they own is off for everyone, as abuse calls for. Workspaces where they are only a member are
 * left alone; there they just lose access. A system administrator cannot be suspended.
 *
 * The account goes first and its sessions end at once; then its workspaces, one by one. If that
 * stops halfway, suspending again completes it (it is "already suspended" only once nothing is left).
 */
export class SuspendUser {
  constructor(
    private readonly users: UserRepository,
    private readonly accounts: AccountRepository,
    private readonly workspaces: WorkspaceRepository,
    private readonly revokeSessions: RevokeUserSessions,
  ) {}

  /** `deactivated`: they could sign in until this suspension (also when it completes one that stopped halfway). */
  async execute(props: SuspendUserProps): Promise<{ user: User; workspaceIds: string[]; deactivated: boolean }> {
    const reason = parseSuspensionReason(props.reason);
    const user = await this.users.findById(props.userId);
    if (!user) throw new EntityNotFoundError('User not found');
    if (user.isSystemAdmin) throw new DomainValidationError('A system administrator cannot be suspended');
    const already = !!user.suspendedReason;

    if (!already) {
      // Kept to give back on reactivation: someone already deactivated comes back deactivated
      user.activeBeforeSuspension = user.isActive;
      user.isActive = false;
      user.suspendedReason = reason;
      await this.users.update(user);
      await this.revokeSessions.execute({ userId: user.getId() });
    }

    const account = await this.accounts.findByOwnerId(user.getId());
    const owned = account ? await this.workspaces.findByAccountIdOrderByCreatedAt(account.getId()) : [];
    const suspend = new SuspendWorkspace(this.workspaces);
    const workspaceIds: string[] = [];
    for (const workspace of owned) {
      if (workspace.isSuspended()) continue;
      await suspend.execute({ workspaceId: workspace.getId(), reason, suspendedById: props.suspendedById, withOwner: true, now: props.now });
      workspaceIds.push(workspace.getId());
    }
    if (already && workspaceIds.length === 0) throw new DomainValidationError('The user is already suspended');
    return { user, workspaceIds, deactivated: user.activeBeforeSuspension === true };
  }
}

/** Lets a suspended account back in, with the workspaces that were suspended because of it. */
export class ReactivateUser {
  constructor(
    private readonly users: UserRepository,
    private readonly accounts: AccountRepository,
    private readonly workspaces: WorkspaceRepository,
  ) {}

  async execute(props: { userId: string; now?: Date }): Promise<{ user: User; workspaceIds: string[]; reason: string }> {
    const user = await this.users.findById(props.userId);
    if (!user) throw new EntityNotFoundError('User not found');
    if (!user.suspendedReason) throw new DomainValidationError('The user is not suspended');
    const reason = user.suspendedReason;

    user.isActive = user.activeBeforeSuspension ?? true;
    user.activeBeforeSuspension = null;
    user.suspendedReason = null;
    await this.users.update(user);

    const account = await this.accounts.findByOwnerId(user.getId());
    const owned = account ? await this.workspaces.findByAccountIdOrderByCreatedAt(account.getId()) : [];
    const reactivate = new ReactivateWorkspace(this.workspaces);
    const workspaceIds: string[] = [];
    // Only those suspended with the owner: one suspended on its own stays so
    for (const workspace of owned) {
      if (!workspace.isSuspended() || !workspace.suspendedWithOwner) continue;
      await reactivate.execute({ workspaceId: workspace.getId(), now: props.now });
      workspaceIds.push(workspace.getId());
    }
    return { user, workspaceIds, reason };
  }
}
