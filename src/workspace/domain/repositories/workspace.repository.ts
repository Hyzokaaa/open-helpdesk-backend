import { SortOptions } from '../../../shared/domain/sort-options';
import { Workspace } from '../entities/workspace';

/** What the system administrators' list shows of each workspace besides its own fields. */
export interface WorkspaceListStats {
  memberCount: number;
  ticketCount: number;
  createdAt: Date | null;
}

export interface WorkspaceRepository {
  create(workspace: Workspace): Promise<void>;
  /** A live workspace: not deleted and not suspended. */
  findById(id: string): Promise<Workspace | null>;
  /** Also a suspended one, for system administrators and the suspension itself. */
  findByIdIncludingSuspended(id: string): Promise<Workspace | null>;
  /** Suspended ones too: WorkspaceSuspensionGuard turns them away with their own answer. */
  findBySlug(slug: string): Promise<Workspace | null>;
  findByCustomDomain(domain: string): Promise<Workspace[]>;
  /** Live workspaces whose custom domain is verified, for the daily DNS check. */
  findWithVerifiedCustomDomain(): Promise<Workspace[]>;
  findAll(sort?: SortOptions, includeSuspended?: boolean): Promise<Workspace[]>;
  /** Members, live tickets and creation date of the given workspaces, keyed by workspace id. */
  findListStats(ids: string[]): Promise<Map<string, WorkspaceListStats>>;
  update(workspace: Workspace): Promise<void>;
  /** Erases the workspace for good, deleted or not; its data goes with it. */
  delete(id: string): Promise<void>;
  /** Slugs stay taken by deleted workspaces until they are purged. */
  existsBySlug(slug: string): Promise<boolean>;
  /** Turns the workspace off until it is restored or purged. */
  softDelete(id: string, deletedById: string, purgeAt: Date): Promise<void>;
  restore(id: string): Promise<void>;
  /** Turns the workspace off for everyone and everything, with no purge date. */
  suspend(id: string, by: { userId: string; reason: string; withOwner: boolean; at: Date }): Promise<void>;
  /** Turns it back on, remembering when the suspension ran. */
  reactivate(id: string, at: Date): Promise<void>;
  findSuspendedIds(): Promise<string[]>;
  /** A deleted workspace, waiting to be purged. */
  findDeletedById(id: string): Promise<Workspace | null>;
  /** Deleted workspaces, of one account or of all of them, soonest purge first. */
  findDeleted(accountId?: string): Promise<Workspace[]>;
  /** Deleted workspaces whose purge date has come. */
  findDueForPurge(now: Date): Promise<Workspace[]>;
  /** Deleted workspaces purged before the given date whose owner has not been reminded yet. */
  findDueForPurgeReminder(before: Date): Promise<Workspace[]>;
  markPurgeReminderSent(id: string, at: Date): Promise<void>;
  countByAccountId(accountId: string): Promise<number>;
  findByAccountIdOrderByCreatedAt(accountId: string): Promise<Workspace[]>;
}
