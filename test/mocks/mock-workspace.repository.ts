import { Workspace } from '../../src/workspace/domain/entities/workspace';
import { WorkspaceListStats, WorkspaceRepository } from '../../src/workspace/domain/repositories/workspace.repository';
import { PaginatedResult } from '../../src/shared/domain/paginated-result';
import { WorkspaceDirectoryEntry, WorkspaceDirectoryFilter, WorkspaceDirectoryStatus } from '../../src/workspace/domain/workspace-directory';

import { CustomDomainHolder } from '../../src/workspace/domain/services/workspace-custom-domain-trust';
export class MockWorkspaceRepository implements WorkspaceRepository {
  private workspaces: Workspace[] = [];
  private stats = new Map<string, WorkspaceListStats>();

  /** What findListStats returns for a workspace; without it, zeros and no date. */
  setStats(id: string, stats: WorkspaceListStats): void {
    this.stats.set(id, stats);
  }

  /** In memory, by name; the SQL itself is checked against Postgres. */
  async findDirectoryPage(filter: WorkspaceDirectoryFilter): Promise<PaginatedResult<WorkspaceDirectoryEntry>> {
    const found = this.workspaces
      .filter((w) => !filter.search || `${w.name} ${w.slug}`.toLowerCase().includes(filter.search.toLowerCase()))
      .filter((w) => !filter.excludeIds?.includes(w.getId()))
      .filter((w) => filter.status === WorkspaceDirectoryStatus.ALL || (filter.status === WorkspaceDirectoryStatus.SUSPENDED) === w.isSuspended())
      .sort((a, b) => a.name.localeCompare(b.name) * (filter.sortOrder === 'asc' ? 1 : -1));
    const stats = await this.findListStats(found.map((w) => w.getId()));
    const start = (filter.page - 1) * filter.limit;
    return {
      items: found.slice(start, start + filter.limit).map((workspace) => ({
        workspace,
        ownerName: null,
        memberCount: stats.get(workspace.getId())?.memberCount ?? 0,
        ticketCount: stats.get(workspace.getId())?.ticketCount ?? 0,
        createdAt: stats.get(workspace.getId())?.createdAt ?? null,
      })),
      total: found.length,
      page: filter.page,
      limit: filter.limit,
    };
  }

  async findListStats(ids: string[]): Promise<Map<string, WorkspaceListStats>> {
    return new Map(ids.map((id) => [id, this.stats.get(id) ?? { memberCount: 0, ticketCount: 0, createdAt: null }]));
  }

  async create(workspace: Workspace): Promise<void> {
    this.workspaces.push(workspace);
  }

  /** Like the real repository, ordinary lookups do not see deleted workspaces. */
  private get live(): Workspace[] {
    return this.workspaces.filter((w) => !w.deletedAt);
  }

  /** Not suspended either: like the real repository, lookups by id, by domain and the full list skip them */
  private get active(): Workspace[] {
    return this.live.filter((w) => !w.suspendedAt);
  }

  async findById(id: string): Promise<Workspace | null> {
    return this.active.find((w) => w.getId() === id) ?? null;
  }

  async findByIdIncludingSuspended(id: string): Promise<Workspace | null> {
    return this.live.find((w) => w.getId() === id) ?? null;
  }

  async findBySlug(slug: string): Promise<Workspace | null> {
    return this.live.find((w) => w.slug === slug) ?? null;
  }

  async findVerifiedCustomDomainHolder(domain: string): Promise<CustomDomainHolder | null> {
    const w = this.workspaces.find((x) => x.customDomain === domain && x.customDomainVerified);
    return w ? { id: w.getId(), name: w.name, slug: w.slug, deleted: !!w.deletedAt, checkFailures: w.customDomainCheckFailures } : null;
  }

  async releaseCustomDomain(workspaceId: string): Promise<void> {
    const w = this.workspaces.find((x) => x.getId() === workspaceId);
    if (w) w.customDomainVerified = false;
  }

  async findVerifiedCustomDomainOwnerId(domain: string): Promise<string | null> {
    return this.workspaces.find((w) => w.customDomain === domain && w.customDomainVerified)?.getId() ?? null;
  }

  async findByCustomDomain(domain: string): Promise<Workspace[]> {
    return this.active.filter((w) => w.customDomain === domain);
  }

  async findWithVerifiedCustomDomain(): Promise<Workspace[]> {
    return this.active.filter((w) => w.customDomain && w.customDomainVerified);
  }

  async findAll(_sort?: unknown, includeSuspended = false): Promise<Workspace[]> {
    return includeSuspended ? this.live : this.active;
  }

  async suspend(id: string, by: { userId: string; reason: string; withOwner: boolean; at: Date }): Promise<void> {
    const workspace = this.workspaces.find((w) => w.getId() === id);
    if (!workspace) return;
    workspace.suspendedAt = by.at;
    workspace.suspendedById = by.userId;
    workspace.suspendedReason = by.reason;
    workspace.suspendedWithOwner = by.withOwner;
  }

  async reactivate(id: string, at: Date): Promise<void> {
    const workspace = this.workspaces.find((w) => w.getId() === id);
    if (!workspace?.suspendedAt) return;
    workspace.lastSuspensionStartedAt = workspace.suspendedAt;
    workspace.lastSuspensionEndedAt = at;
    workspace.suspendedAt = null;
    workspace.suspendedById = null;
    workspace.suspendedReason = null;
    workspace.suspendedWithOwner = false;
  }

  async findSuspendedIds(): Promise<string[]> {
    return this.live.filter((w) => !!w.suspendedAt).map((w) => w.getId());
  }

  async softDelete(id: string, deletedById: string, purgeAt: Date): Promise<void> {
    const workspace = this.workspaces.find((w) => w.getId() === id);
    if (!workspace) return;
    workspace.deletedAt = new Date();
    workspace.deletedById = deletedById;
    workspace.purgeAt = purgeAt;
    workspace.purgeReminderSentAt = null;
  }

  async restore(id: string): Promise<void> {
    const workspace = this.workspaces.find((w) => w.getId() === id);
    if (!workspace) return;
    workspace.deletedAt = null;
    workspace.deletedById = null;
    workspace.purgeAt = null;
    workspace.purgeReminderSentAt = null;
  }

  async findDeletedById(id: string): Promise<Workspace | null> {
    return this.workspaces.find((w) => w.getId() === id && !!w.deletedAt) ?? null;
  }

  async findDeleted(accountId?: string): Promise<Workspace[]> {
    return this.workspaces.filter((w) => !!w.deletedAt && (!accountId || w.accountId === accountId));
  }

  async findDueForPurge(now: Date): Promise<Workspace[]> {
    return this.workspaces.filter((w) => !!w.deletedAt && !!w.purgeAt && w.purgeAt <= now);
  }

  async findDueForPurgeReminder(before: Date): Promise<Workspace[]> {
    return this.workspaces.filter((w) => !!w.deletedAt && !!w.purgeAt && w.purgeAt <= before && !w.purgeReminderSentAt);
  }

  async markPurgeReminderSent(id: string, at: Date): Promise<void> {
    const workspace = this.workspaces.find((w) => w.getId() === id);
    if (workspace) workspace.purgeReminderSentAt = at;
  }

  async update(workspace: Workspace): Promise<void> {
    const index = this.workspaces.findIndex((w) => w.getId() === workspace.getId());
    // As the real one: the slug changes only through changeSlug
    if (index >= 0) {
      workspace.slug = this.workspaces[index].slug;
      this.workspaces[index] = workspace;
    }
  }

  async delete(id: string): Promise<void> {
    this.workspaces = this.workspaces.filter((w) => w.getId() !== id);
  }

  /** Old addresses, as the aliases table keeps them. */
  aliases: { slug: string; workspaceId: string; createdAt: Date }[] = [];

  async existsBySlug(slug: string): Promise<boolean> {
    return (await this.findSlugOwnerId(slug)) !== null;
  }

  async findBySlugOrAlias(slug: string): Promise<Workspace | null> {
    const current = await this.findBySlug(slug);
    if (current) return current;
    const alias = this.aliases.find((a) => a.slug === slug);
    return alias ? this.findByIdIncludingSuspended(alias.workspaceId) : null;
  }

  async findSlugOwnerId(slug: string): Promise<string | null> {
    return this.workspaces.find((w) => w.slug === slug)?.getId() ?? this.aliases.find((a) => a.slug === slug)?.workspaceId ?? null;
  }

  async findLastSlugChangeAt(workspaceId: string): Promise<Date | null> {
    const own = this.aliases.filter((a) => a.workspaceId === workspaceId).map((a) => a.createdAt.getTime());
    return own.length ? new Date(Math.max(...own)) : null;
  }

  async changeSlug(workspaceId: string, from: string, to: string, at = new Date()): Promise<void> {
    this.aliases = this.aliases.filter((a) => !(a.slug === to && a.workspaceId === workspaceId));
    this.aliases.push({ slug: from, workspaceId, createdAt: at });
    const workspace = this.workspaces.find((w) => w.getId() === workspaceId);
    if (workspace) workspace.slug = to;
  }

  async countByAccountId(accountId: string): Promise<number> {
    return this.live.filter((w) => w.accountId === accountId).length;
  }

  async findByAccountIdOrderByCreatedAt(accountId: string): Promise<Workspace[]> {
    return this.workspaces.filter((w) => w.accountId === accountId);
  }

  seed(workspace: Workspace): void {
    this.workspaces.push(workspace);
  }
}
