import { Query } from '../../../shared/domain/query';
import { PaginatedResult } from '../../../shared/domain/paginated-result';
import { AuditLogFilters, AuditLogRepository } from '../../domain/repositories/audit-log.repository';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../workspace/domain/permissions';
import { AuditActorRepository } from '../../domain/repositories/audit-actor.repository';
import { AuditActorView, auditActorName, auditActorView } from '../../domain/audit-actor-view';

interface Props {
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
  filters: AuditLogFilters;
  page: number;
  limit: number;
}

export interface AuditLogItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  userId: string | null;
  workspaceId: string | null;
  metadata: Record<string, unknown> | null;
  category: string;
  level: string;
  source: string | null;
  createdAt?: Date;
  /** Who acted, by name (their email when they have none), also when they left; null for the system. */
  userName?: string | null;
}

export interface AuditLogPage extends PaginatedResult<AuditLogItem> {
  /** The people who acted on this page, by id, whether or not they are still members. */
  actors?: Record<string, AuditActorView>;
}

export class ListAuditLogQuery implements Query<Props, AuditLogPage> {
  constructor(
    private readonly repository: AuditLogRepository,
    private readonly ensurePermission: EnsureWorkspacePermission,
    private readonly actorRepository?: AuditActorRepository,
  ) {}

  async execute(props: Props): Promise<AuditLogPage> {
    await this.ensurePermission.execute({
      workspaceId: props.workspaceId,
      userId: props.userId,
      permission: PERMISSIONS.AUDIT_LOG_VIEW,
      isSystemAdmin: props.isSystemAdmin,
    });

    const result = await this.repository.findAll(
      props.workspaceId,
      props.filters,
      props.page,
      props.limit,
    );

    const actors = this.actorRepository ? await this.describeActors(props.workspaceId, result.items.map((e) => e.userId)) : undefined;

    return {
      ...(actors && { actors }),
      items: result.items.map((entry) => ({
        id: entry.getId(),
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        userId: entry.userId,
        workspaceId: entry.workspaceId,
        metadata: entry.metadata,
        category: entry.category,
        level: entry.level,
        source: entry.source,
        createdAt: entry.createdAt,
        ...(actors && { userName: entry.userId && actors[entry.userId] ? auditActorName(actors[entry.userId]) : null }),
      })),
      total: result.total,
      page: result.page,
      limit: result.limit,
    };
  }

  private async describeActors(workspaceId: string, userIds: (string | null)[]): Promise<Record<string, AuditActorView>> {
    const ids = [...new Set(userIds.filter((id): id is string => !!id))];
    const found = await this.actorRepository!.findActors(workspaceId, ids);
    return Object.fromEntries(found.map((a) => [a.userId, auditActorView(a)]));
  }
}
