import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';

/** What the system log keeps of an update: no person did it, and no workspace owns it. */
export interface UpdateAuditEntry {
  action: AuditAction.SYSTEM_UPDATE_STARTED | AuditAction.SYSTEM_UPDATE_FINISHED | AuditAction.SYSTEM_UPDATE_FAILED | AuditAction.SYSTEM_VERSION_CHANGED;
  from: string;
  to: string;
  failure?: string;
}

/**
 * Writes an update in the system log, before anyone is told: the record stays even when the notice
 * cannot go out, or nobody reads it. Losing the record never stops the notice either.
 */
export async function auditUpdate(createAuditLog: CreateAuditLogEntry | undefined, entry: UpdateAuditEntry): Promise<void> {
  if (!createAuditLog) return;
  await createAuditLog.execute({
    action: entry.action,
    category: AuditCategory.SYSTEM,
    level: entry.action === AuditAction.SYSTEM_UPDATE_FAILED ? AuditLevel.ERROR : AuditLevel.INFO,
    source: 'system',
    entityType: 'system-update',
    entityId: entry.to,
    userId: null,
    workspaceId: null,
    metadata: { from: entry.from, to: entry.to, ...(entry.failure ? { failure: entry.failure } : {}) },
  }).catch(() => {});
}
