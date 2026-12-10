import { Controller, Get, Inject } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../../../../shared/nest/decorators/public.decorator';
import { TypeOrmSystemEmailSettingsRepository } from '../../typeorm/repositories/typeorm-system-email-settings.repository';
import { TypeOrmSystemBrandingRepository } from '../../typeorm/repositories/typeorm-system-branding.repository';
import { TypeOrmSystemNotificationSettingsRepository } from '../../typeorm/repositories/typeorm-system-notification-settings.repository';
import { TypeOrmSystemAnalyticsSettingsRepository } from '../../typeorm/repositories/typeorm-system-analytics-settings.repository';
import { toPublicAnalyticsConfig } from '../../../domain/services/analytics-public-config';
import { DEFAULT_AVATAR_STYLE } from '../../../domain/enums/avatar-style.enum';
import { DEFAULT_TICKET_OPEN_MODE } from '../../../domain/enums/ticket-open-mode.enum';
import { TypeOrmSystemInterfaceSettingsRepository } from '../../typeorm/repositories/typeorm-system-interface-settings.repository';
import { TypeOrmSystemLanguageSettingsRepository } from '../../../../user/infrastructure/typeorm/repositories/typeorm-system-language-settings.repository';
import { StorageService } from '../../../../shared/domain/storage-service';
import { STORAGE_SERVICE } from '../../../../shared/shared.module';
import { ConfigService } from '@nestjs/config';
import { sessionPolicyFromConfig } from '../../../../user/infrastructure/nest/session-policy';
import { TypeOrmSystemAiSettingsRepository } from '../../../../ai/infrastructure/typeorm/repositories/typeorm-system-ai-settings.repository';
import { ResolveAiConfig } from '../../../../ai/domain/services/ai-config-resolve';

const DAY_MS = 24 * 60 * 60 * 1000;

@Public()
@SkipThrottle()
@Controller('config')
export class CoreConfigController {
  constructor(
    @Inject() private readonly systemEmailRepo: TypeOrmSystemEmailSettingsRepository,
    @Inject() private readonly systemBrandingRepo: TypeOrmSystemBrandingRepository,
    @Inject() private readonly systemNotificationSettingsRepo: TypeOrmSystemNotificationSettingsRepository,
    @Inject() private readonly systemAnalyticsSettingsRepo: TypeOrmSystemAnalyticsSettingsRepository,
    @Inject() private readonly systemLanguageSettingsRepo: TypeOrmSystemLanguageSettingsRepository,
    @Inject() private readonly systemInterfaceSettingsRepo: TypeOrmSystemInterfaceSettingsRepository,
    @Inject() private readonly systemAiSettingsRepo: TypeOrmSystemAiSettingsRepository,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    private readonly config: ConfigService,
  ) {}

  @Get('public')
  async getPublicConfig() {
    const dbSettings = await this.systemEmailRepo.find();
    const emailFrom = dbSettings?.smtpFrom || process.env.EMAIL_FROM || null;
    const branding = await this.systemBrandingRepo.find();
    const notificationSettings = await this.systemNotificationSettingsRepo.find();
    const analyticsSettings = await this.systemAnalyticsSettingsRepo.find();
    const languageSettings = await this.systemLanguageSettingsRepo.find();
    const interfaceSettings = await this.systemInterfaceSettingsRepo.find();
    return {
      upgradeNotificationsEnabled: notificationSettings?.upgradeEnabled ?? true,
      saasMode: false,
      // A provider set in Administration that can be used (its key still readable)
      aiEnabled: !!(await new ResolveAiConfig(this.systemAiSettingsRepo).resolve({})),
      emailConfigured: !!(dbSettings?.smtpHost) || !!(process.env.SMTP_HOST && process.env.SMTP_USER) || !!process.env.EMAIL_API_KEY,
      systemEmailFrom: emailFrom,
      brandingAppName: branding?.appName ?? null,
      brandingAppSubtitle: branding?.appSubtitle ?? null,
      brandingLogo: branding?.logo ? await this.storage.getPresignedUrl(branding.logo) : null,
      brandingIcon: branding?.icon ? await this.storage.getPresignedUrl(branding.icon) : null,
      // How people without a photo are drawn outside a workspace, and in those that keep this choice
      avatarStyle: branding?.avatarStyle ?? DEFAULT_AVATAR_STYLE,
      // Where tickets open in the workspaces and for the people that keep this choice
      ticketOpenMode: interfaceSettings?.ticketOpenMode ?? DEFAULT_TICKET_OPEN_MODE,
      analytics: toPublicAnalyticsConfig(analyticsSettings),
      // The installation's default language, before the browser's; null leaves it to the browser
      defaultLanguage: languageSettings?.defaultLanguage ?? null,
      // How long "keep me signed in" lasts, so the sign-in page can say it
      sessionRememberDays: Math.round(sessionPolicyFromConfig(this.config).rememberedSessionTtlMs / DAY_MS),
      // The installation's own address, through which a custom domain picks up the session of another (#37)
      appUrl: this.config.get<string>('FRONTEND_URL', 'http://localhost:5173'),
    };
  }
}
