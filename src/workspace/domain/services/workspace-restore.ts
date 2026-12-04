import { EntityNotFoundError } from '../../../shared/domain/errors';
import { AccountRepository } from '../../../account/domain/repositories/account.repository';
import { UserRepository } from '../../../user/domain/repositories/user.repository';
import { Workspace } from '../entities/workspace';
import { WorkspaceRepository } from '../repositories/workspace.repository';
import { EnsureWorkspaceOwner } from './workspace-ensure-owner';
import { ReactivateWorkspace, SuspendWorkspace } from './workspace-suspension';

interface RestoreWorkspaceProps {
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
}

export interface RestoredWorkspace {
  workspace: Workspace;
  /**
   * What restoring changed to match its owner's suspension, which moved on while it was deleted:
   * suspended with them, or reactivated with them. Null when nothing changed.
   */
  withOwner: 'suspended' | 'reactivated' | null;
}

/** Brings a deleted workspace back exactly as it was, while it has not been purged. */
export class RestoreWorkspace {
  constructor(
    private readonly repository: WorkspaceRepository,
    private readonly ensureOwner: EnsureWorkspaceOwner,
    private readonly accounts: AccountRepository,
    private readonly users: UserRepository,
  ) {}

  async execute(props: RestoreWorkspaceProps): Promise<RestoredWorkspace> {
    const deleted = await this.repository.findDeletedById(props.workspaceId);
    if (!deleted) throw new EntityNotFoundError('Deleted workspace not found');

    await this.ensureOwner.execute({ workspace: deleted, userId: props.userId, isSystemAdmin: props.isSystemAdmin });

    await this.repository.restore(deleted.getId());
    const withOwner = await this.matchOwner(deleted, props.userId);
    // Suspended ones too: restoring does not lift a suspension
    const restored = await this.repository.findByIdIncludingSuspended(deleted.getId());
    if (!restored) throw new EntityNotFoundError('Workspace not found');
    return { workspace: restored, withOwner };
  }

  /**
   * A deleted workspace is left out when its owner is suspended or reactivated: it comes back as
   * the rest of theirs are, suspended while they are, and live once they are no longer.
   */
  private async matchOwner(workspace: Workspace, restoredById: string): Promise<RestoredWorkspace['withOwner']> {
    const account = workspace.accountId ? await this.accounts.findById(workspace.accountId) : null;
    const owner = account ? await this.users.findById(account.ownerId) : null;
    const ownerSuspended = !!owner?.suspendedReason;

    if (ownerSuspended && !workspace.isSuspended()) {
      await new SuspendWorkspace(this.repository).execute({
        workspaceId: workspace.getId(), reason: owner!.suspendedReason, suspendedById: restoredById, withOwner: true,
      });
      return 'suspended';
    }
    if (!ownerSuspended && workspace.isSuspended() && workspace.suspendedWithOwner) {
      await new ReactivateWorkspace(this.repository).execute({ workspaceId: workspace.getId() });
      return 'reactivated';
    }
    return null;
  }
}
