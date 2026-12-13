import { SystemUpdateEventsController } from './infrastructure/nest/controllers/system-update-events.controller';
import { SystemUpdateStateModel } from './infrastructure/typeorm/models/system-update-state.model';
import { TypeOrmSystemUpdateStateRepository } from './infrastructure/typeorm/repositories/typeorm-system-update-state.repository';
import { RunningVersionNotifier } from './infrastructure/nest/services/running-version.notifier';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SharedModule } from '../shared/shared.module';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { UserModule } from '../user/user.module';
import { NotificationModule } from '../notification/notification.module';
import { NoticeModule } from '../notification/notice.module';
import { CoreConfigController } from './infrastructure/nest/controllers/core-config.controller';
import { SystemEmailSettingsController } from './infrastructure/nest/controllers/system-email-settings.controller';
import { SystemBrandingController } from './infrastructure/nest/controllers/system-branding.controller';
import { SystemNotificationSettingsController } from './infrastructure/nest/controllers/system-notification-settings.controller';
import { SystemVersionController } from './infrastructure/nest/controllers/system-version.controller';
import { SystemAnalyticsController } from './infrastructure/nest/controllers/system-analytics.controller';
import { BrandIconController } from './infrastructure/nest/controllers/brand-icon.controller';
import { SystemLanguageController } from './infrastructure/nest/controllers/system-language.controller';
import { SystemSafetyController } from './infrastructure/nest/controllers/system-safety.controller';
import { SystemSafetySettingsModel } from './infrastructure/typeorm/models/system-safety-settings.model';
import { TypeOrmSystemSafetySettingsRepository } from './infrastructure/typeorm/repositories/typeorm-system-safety-settings.repository';
import { SystemEmailDeliveryController } from './infrastructure/nest/controllers/system-email-delivery.controller';
import { SystemEmailDeliverySettingsModel } from './infrastructure/typeorm/models/system-email-delivery-settings.model';
import { TypeOrmSystemEmailDeliverySettingsRepository } from './infrastructure/typeorm/repositories/typeorm-system-email-delivery-settings.repository';
import { SystemInterfaceController } from './infrastructure/nest/controllers/system-interface.controller';
import { SystemInterfaceSettingsModel } from './infrastructure/typeorm/models/system-interface-settings.model';
import { TypeOrmSystemInterfaceSettingsRepository } from './infrastructure/typeorm/repositories/typeorm-system-interface-settings.repository';
import { WorkspaceModule } from '../workspace/workspace.module';
import { SystemEmailSettingsModel } from './infrastructure/typeorm/models/system-email-settings.model';
import { SystemBrandingModel } from './infrastructure/typeorm/models/system-branding.model';
import { SystemNotificationSettingsModel } from './infrastructure/typeorm/models/system-notification-settings.model';
import { SystemAnalyticsSettingsModel } from './infrastructure/typeorm/models/system-analytics-settings.model';
import { TypeOrmSystemEmailSettingsRepository } from './infrastructure/typeorm/repositories/typeorm-system-email-settings.repository';
import { TypeOrmSystemBrandingRepository } from './infrastructure/typeorm/repositories/typeorm-system-branding.repository';
import { TypeOrmSystemNotificationSettingsRepository } from './infrastructure/typeorm/repositories/typeorm-system-notification-settings.repository';
import { TypeOrmSystemAnalyticsSettingsRepository } from './infrastructure/typeorm/repositories/typeorm-system-analytics-settings.repository';
import { VersionCheckScheduler } from './infrastructure/nest/services/version-check.scheduler';
import { NodeMailDnsLookup } from '../email/infrastructure/dns/node-mail-dns-lookup';
import { AIModule } from '../ai/ai.module';

@Module({
  imports: [SharedModule, AuditLogModule, UserModule, NotificationModule, NoticeModule, WorkspaceModule, AIModule, TypeOrmModule.forFeature([SystemEmailSettingsModel, SystemBrandingModel, SystemNotificationSettingsModel, SystemAnalyticsSettingsModel, SystemInterfaceSettingsModel, SystemEmailDeliverySettingsModel, SystemSafetySettingsModel, SystemUpdateStateModel])],
  controllers: [CoreConfigController, SystemEmailSettingsController, SystemBrandingController, SystemNotificationSettingsController, SystemVersionController, SystemAnalyticsController, BrandIconController, SystemLanguageController, SystemInterfaceController, SystemEmailDeliveryController, SystemSafetyController, SystemUpdateEventsController],
  providers: [NodeMailDnsLookup, TypeOrmSystemEmailSettingsRepository, TypeOrmSystemBrandingRepository, TypeOrmSystemNotificationSettingsRepository, TypeOrmSystemAnalyticsSettingsRepository, TypeOrmSystemInterfaceSettingsRepository, TypeOrmSystemEmailDeliverySettingsRepository, TypeOrmSystemSafetySettingsRepository, VersionCheckScheduler, TypeOrmSystemUpdateStateRepository, RunningVersionNotifier],
  exports: [AIModule, TypeOrmSystemSafetySettingsRepository, TypeOrmSystemInterfaceSettingsRepository, TypeOrmSystemEmailDeliverySettingsRepository, TypeOrmSystemEmailSettingsRepository, TypeOrmSystemBrandingRepository, TypeOrmSystemNotificationSettingsRepository, TypeOrmSystemAnalyticsSettingsRepository],
})
export class CoreConfigModule {}
