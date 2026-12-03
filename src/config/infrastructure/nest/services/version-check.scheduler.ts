import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { VersionCheck } from '../../../domain/services/version-check';
import { NotifyVersionUpdate } from '../../../domain/services/version-notify';
import { NoticeService } from '../../../../notification/infrastructure/nest/services/notice.service';
import { TypeOrmSystemNotificationSettingsRepository } from '../../typeorm/repositories/typeorm-system-notification-settings.repository';
import { SystemNotificationSettings } from '../../../domain/entities/system-notification-settings';
import { resolveBackendVersion } from '../resolve-backend-version';
import { bringsNewerBackend } from '../../../domain/services/version-newer-release';

const backendVersion: string = resolveBackendVersion();

@Injectable()
export class VersionCheckScheduler {
  private readonly logger = new Logger(VersionCheckScheduler.name);
  private versionCheck: VersionCheck;

  constructor(
    @Inject() private readonly notificationSettingsRepository: TypeOrmSystemNotificationSettingsRepository,
    @Inject() private readonly notices: NoticeService,
    @Inject() private readonly idGenerator: UlidGenerator,
  ) {
    this.versionCheck = new VersionCheck(backendVersion);
  }

  @Cron(CronExpression.EVERY_HOUR)
  async checkForUpdates(): Promise<void> {
    try {
      const result = await this.versionCheck.execute();
      const latestProduct = result.latestRelease?.product;
      if (!latestProduct || !bringsNewerBackend(result.latestRelease, backendVersion)) return;

      const settings = (await this.notificationSettingsRepository.find()) ?? SystemNotificationSettings.defaults(this.idGenerator.create());
      const notified = await new NotifyVersionUpdate(settings, this.notices, (s) => this.notificationSettingsRepository.save(s)).execute(latestProduct);
      if (notified) {
        const { inApp, email, matrix } = notified.sent;
        this.logger.log(`Upgrade notice for v${notified.version}: ${inApp.length} in the app, ${email.length} by email, ${matrix.length} on Matrix`);
      }
    } catch (err) {
      this.logger.error(`Version check failed: ${(err as Error).message}`);
    }
  }
}
