import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { StorageService } from '../../../../shared/domain/storage-service';
import { STORAGE_SERVICE } from '../../../../shared/shared.module';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { CreateAuditLogEntry } from '../../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../../audit-log/domain/enums/audit-level.enum';
import { TypeOrmAuditLogRepository } from '../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { PurgeDeletedItems } from '../../../domain/services/deleted-items-purge';
import { TypeOrmDeletedItemsRepository } from '../../typeorm/repositories/typeorm-deleted-items.repository';
import { TypeOrmDeletedItemsSettingsRepository } from '../../typeorm/repositories/typeorm-deleted-items-settings.repository';

/** The hour of the day, in the server's time zone, at which deleted items past retention are erased. */
export const DELETED_ITEMS_PURGE_HOUR = 3;

export function nextDeletedItemsPurgeRun(now: Date = new Date()): Date {
  const next = new Date(now);
  next.setHours(DELETED_ITEMS_PURGE_HOUR, 0, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);
  return next;
}

/**
 * Once a day, erases the deleted items that outlived the installation's retention (nothing while it
 * keeps them, the default). Idempotent: several instances only erase the same rows once.
 */
@Injectable()
export class DeletedItemsPurgeScheduler {
  private readonly logger = new Logger(DeletedItemsPurgeScheduler.name);

  constructor(
    @Inject() private readonly repository: TypeOrmDeletedItemsRepository,
    @Inject() private readonly settingsRepository: TypeOrmDeletedItemsSettingsRepository,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
    @Inject() private readonly idGenerator: UlidGenerator,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
  ) {}

  @Cron(`0 0 ${DELETED_ITEMS_PURGE_HOUR} * * *`)
  async run(now: Date = new Date()): Promise<void> {
    try {
      const { counts, filesDeleted, retentionDays, failed } = await new PurgeDeletedItems(this.repository, this.settingsRepository, this.storage).execute(now);
      const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
      for (const f of failed) this.logger.error(`Could not purge ${f.kind} ${f.id}: ${f.error}`);
      if (total === 0 && failed.length === 0) return;

      this.logger.log(`Purged ${total} deleted items, ${filesDeleted} files`);
      await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
        action: AuditAction.DELETED_ITEMS_PURGED,
        entityType: 'system',
        entityId: 'deleted-items-retention',
        userId: null,
        workspaceId: null,
        metadata: { counts, total, filesDeleted, retentionDays, ...(failed.length ? { failed } : {}) },
        category: AuditCategory.SYSTEM,
        level: failed.length ? AuditLevel.WARNING : AuditLevel.INFO,
        source: 'system',
      });
    } catch (err) {
      this.logger.error(`Deleted items purge failed: ${(err as Error).message}`);
    }
  }
}
