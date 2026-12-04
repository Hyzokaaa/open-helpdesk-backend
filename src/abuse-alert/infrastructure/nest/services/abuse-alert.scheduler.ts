import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { CreateAuditLogEntry } from '../../../../audit-log/domain/services/audit-log-create';
import { TypeOrmAuditLogRepository } from '../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { NoticeService } from '../../../../notification/infrastructure/nest/services/notice.service';
import { TypeOrmSystemSafetySettingsRepository } from '../../../../config/infrastructure/typeorm/repositories/typeorm-system-safety-settings.repository';
import { SystemSafetySettings } from '../../../../config/domain/entities/system-safety-settings';
import { DetectAbuse } from '../../../domain/services/abuse-detect';
import { RaiseAbuseAlertsCommand } from '../../../application/commands/raise-abuse-alerts.command';
import { SqlAbuseActivityRepository } from '../../typeorm/repositories/sql-abuse-activity.repository';

/**
 * Every five minutes, tells the installation's admins of the workspaces whose last hour went past
 * the limits in Settings → Safety. Several instances may alert twice at worst, never more: each
 * alert is recorded before it is sent.
 */
@Injectable()
export class AbuseAlertScheduler {
  private readonly logger = new Logger(AbuseAlertScheduler.name);

  constructor(
    @Inject() private readonly activity: SqlAbuseActivityRepository,
    @Inject() private readonly safetyRepository: TypeOrmSystemSafetySettingsRepository,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
    @Inject() private readonly notices: NoticeService,
    @Inject() private readonly idGenerator: UlidGenerator,
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async run(now: Date = new Date()): Promise<void> {
    try {
      const settings = (await this.safetyRepository.find()) ?? SystemSafetySettings.defaults('');
      const command = new RaiseAbuseAlertsCommand(
        new DetectAbuse(this.activity),
        new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository),
        this.notices,
      );
      const findings = await command.execute({ limits: settings.abuseAlerts, now });
      for (const f of findings) {
        this.logger.warn(`Abuse alert: ${f.activity.workspaceSlug} ${f.signal} ${f.count} > ${f.limit}`);
      }
    } catch (err) {
      this.logger.error(`Abuse alerts failed: ${(err as Error).message}`);
    }
  }
}
