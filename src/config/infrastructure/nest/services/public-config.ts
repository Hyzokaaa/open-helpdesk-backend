import { ConfigService } from '@nestjs/config';
import { sessionPolicyFromConfig } from '../../../../user/infrastructure/nest/session-policy';
import { StorageService } from '../../../../shared/domain/storage-service';
import { GetPublicConfigQuery, PublicConfigEnvironment } from '../../../application/queries/get-public-config.query';
import { TypeOrmSystemEmailSettingsRepository } from '../../typeorm/repositories/typeorm-system-email-settings.repository';
import { TypeOrmSystemBrandingRepository } from '../../typeorm/repositories/typeorm-system-branding.repository';
import { TypeOrmSystemNotificationSettingsRepository } from '../../typeorm/repositories/typeorm-system-notification-settings.repository';
import { TypeOrmSystemAnalyticsSettingsRepository } from '../../typeorm/repositories/typeorm-system-analytics-settings.repository';
import { TypeOrmSystemInterfaceSettingsRepository } from '../../typeorm/repositories/typeorm-system-interface-settings.repository';
import { TypeOrmSystemLanguageSettingsRepository } from '../../../../user/infrastructure/typeorm/repositories/typeorm-system-language-settings.repository';
import { TypeOrmSystemAiSettingsRepository } from '../../../../ai/infrastructure/typeorm/repositories/typeorm-system-ai-settings.repository';

const DAY_MS = 24 * 60 * 60 * 1000;

/** What a controller serving the public config injects: the core's and any edition's that builds on it. */
export interface PublicConfigSources {
  systemEmailRepo: TypeOrmSystemEmailSettingsRepository;
  systemBrandingRepo: TypeOrmSystemBrandingRepository;
  systemNotificationSettingsRepo: TypeOrmSystemNotificationSettingsRepository;
  systemAnalyticsSettingsRepo: TypeOrmSystemAnalyticsSettingsRepository;
  systemLanguageSettingsRepo: TypeOrmSystemLanguageSettingsRepository;
  systemInterfaceSettingsRepo: TypeOrmSystemInterfaceSettingsRepository;
  systemAiSettingsRepo: TypeOrmSystemAiSettingsRepository;
  storage: StorageService;
}

export function publicConfigQuery(sources: PublicConfigSources): GetPublicConfigQuery {
  return new GetPublicConfigQuery({
    email: sources.systemEmailRepo,
    branding: sources.systemBrandingRepo,
    notifications: sources.systemNotificationSettingsRepo,
    analytics: sources.systemAnalyticsSettingsRepo,
    language: sources.systemLanguageSettingsRepo,
    interface: sources.systemInterfaceSettingsRepo,
    ai: sources.systemAiSettingsRepo,
  }, sources.storage);
}

export function publicConfigEnvironment(config: ConfigService): PublicConfigEnvironment {
  return {
    emailFrom: process.env.EMAIL_FROM || null,
    emailInEnvironment: !!(process.env.SMTP_HOST && process.env.SMTP_USER) || !!process.env.EMAIL_API_KEY,
    sessionRememberDays: Math.round(sessionPolicyFromConfig(config).rememberedSessionTtlMs / DAY_MS),
    appUrl: config.get<string>('FRONTEND_URL', 'http://localhost:5173'),
  };
}
