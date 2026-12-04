import { Module } from '@nestjs/common';
import { SharedModule } from '../shared/shared.module';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { NoticeModule } from '../notification/notice.module';
import { CoreConfigModule } from '../config/config.module';
import { SqlAbuseActivityRepository } from './infrastructure/typeorm/repositories/sql-abuse-activity.repository';
import { AbuseAlertScheduler } from './infrastructure/nest/services/abuse-alert.scheduler';

/** Alerts the installation's admins when a workspace behaves like the abuse seen before: too many tickets or customer emails in an hour. */
@Module({
  imports: [SharedModule, AuditLogModule, NoticeModule, CoreConfigModule],
  providers: [SqlAbuseActivityRepository, AbuseAlertScheduler],
})
export class AbuseAlertModule {}
