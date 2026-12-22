import { Command } from '../../../shared/domain/command';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { RestoreDeletedItem } from '../../domain/services/deleted-item-restore';
import { DeletedItemKind } from '../../domain/enums/deleted-item-kind.enum';

interface Props {
  kind: DeletedItemKind;
  id: string;
  userId: string;
}

const RESTORED: Record<DeletedItemKind, { action: AuditAction; category: AuditCategory }> = {
  [DeletedItemKind.TICKET]: { action: AuditAction.TICKET_RESTORED, category: AuditCategory.TICKET },
  [DeletedItemKind.PROJECT]: { action: AuditAction.PROJECT_RESTORED, category: AuditCategory.CONFIG },
  [DeletedItemKind.DEPARTMENT]: { action: AuditAction.DEPARTMENT_RESTORED, category: AuditCategory.CONFIG },
  [DeletedItemKind.TEAM]: { action: AuditAction.TEAM_RESTORED, category: AuditCategory.CONFIG },
  [DeletedItemKind.ORGANIZATION]: { action: AuditAction.ORGANIZATION_RESTORED, category: AuditCategory.CONFIG },
};

/** A system admin brings a deleted item back; the workspace's own history records it. */
export class RestoreDeletedItemCommand implements Command<Props, { id: string; kind: DeletedItemKind; workspaceSlug: string }> {
  constructor(
    private readonly restore: RestoreDeletedItem,
    private readonly createAuditLog: CreateAuditLogEntry,
  ) {}

  async execute(props: Props) {
    const { item, renamedFrom } = await this.restore.execute({ kind: props.kind, id: props.id });
    const { action, category } = RESTORED[item.kind];
    await this.createAuditLog.execute({
      action,
      category,
      level: AuditLevel.INFO,
      source: 'ui',
      entityType: item.kind,
      entityId: item.id,
      userId: props.userId,
      workspaceId: item.workspaceId,
      metadata: { name: item.name, ...(renamedFrom ? { renamedFrom } : {}), ...(item.reference ? { reference: item.reference } : {}), deletedAt: item.deletedAt.toISOString() },
    });
    return { id: item.id, kind: item.kind, workspaceSlug: item.workspaceSlug };
  }
}
