import { CreateAuditLogEntry } from '../../../../audit-log/domain/services/audit-log-create';
import { TypeOrmAuditLogRepository } from '../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { Inject, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { NoticeService } from '../../../../notification/infrastructure/nest/services/notice.service';
import { NoticeRunningVersion } from '../../../domain/services/version-running-notice';
import { TypeOrmSystemUpdateStateRepository } from '../../typeorm/repositories/typeorm-system-update-state.repository';
import { resolveBackendVersion } from '../resolve-backend-version';

/** On start, tells the installation's admins it runs a new version when no update script will. */
@Injectable()
export class RunningVersionNotifier implements OnApplicationBootstrap {
  private readonly logger = new Logger(RunningVersionNotifier.name);

  constructor(
    @Inject() private readonly repository: TypeOrmSystemUpdateStateRepository,
    @Inject() private readonly notices: NoticeService,
    @Inject() private readonly idGenerator: UlidGenerator,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
  ) {}

  onApplicationBootstrap(): void {
    // Never in the way of starting: the notice goes on its own
    void this.run();
  }

  async run(): Promise<void> {
    const version = resolveBackendVersion();
    try {
      const sent = await new NoticeRunningVersion(this.repository, this.idGenerator, this.notices, new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository)).execute(version);
      if (sent) this.logger.log(`Running v${version}: told ${sent.inApp.length} in the app, ${sent.email.length} by email, ${sent.matrix.length} on Matrix`);
    } catch (err) {
      this.logger.error(`Could not record the running version: ${(err as Error).message}`);
    }
  }
}
