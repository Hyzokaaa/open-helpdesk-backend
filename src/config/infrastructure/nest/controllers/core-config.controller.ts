import { Controller, Get, Inject } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../../../../shared/nest/decorators/public.decorator';
import { TypeOrmSystemEmailSettingsRepository } from '../../typeorm/repositories/typeorm-system-email-settings.repository';
import { TypeOrmSystemBrandingRepository } from '../../typeorm/repositories/typeorm-system-branding.repository';
import { TypeOrmSystemNotificationSettingsRepository } from '../../typeorm/repositories/typeorm-system-notification-settings.repository';
import { TypeOrmSystemAnalyticsSettingsRepository } from '../../typeorm/repositories/typeorm-system-analytics-settings.repository';
import { TypeOrmSystemInterfaceSettingsRepository } from '../../typeorm/repositories/typeorm-system-interface-settings.repository';
import { TypeOrmSystemLanguageSettingsRepository } from '../../../../user/infrastructure/typeorm/repositories/typeorm-system-language-settings.repository';
import { StorageService } from '../../../../shared/domain/storage-service';
import { STORAGE_SERVICE } from '../../../../shared/shared.module';
import { ConfigService } from '@nestjs/config';
import { publicConfigEnvironment, publicConfigQuery } from '../services/public-config';
import { TypeOrmSystemAiSettingsRepository } from '../../../../ai/infrastructure/typeorm/repositories/typeorm-system-ai-settings.repository';

@Public()
@SkipThrottle()
@Controller('config')
export class CoreConfigController {
  constructor(
    @Inject() readonly systemEmailRepo: TypeOrmSystemEmailSettingsRepository,
    @Inject() readonly systemBrandingRepo: TypeOrmSystemBrandingRepository,
    @Inject() readonly systemNotificationSettingsRepo: TypeOrmSystemNotificationSettingsRepository,
    @Inject() readonly systemAnalyticsSettingsRepo: TypeOrmSystemAnalyticsSettingsRepository,
    @Inject() readonly systemLanguageSettingsRepo: TypeOrmSystemLanguageSettingsRepository,
    @Inject() readonly systemInterfaceSettingsRepo: TypeOrmSystemInterfaceSettingsRepository,
    @Inject() readonly systemAiSettingsRepo: TypeOrmSystemAiSettingsRepository,
    @Inject(STORAGE_SERVICE) readonly storage: StorageService,
    private readonly config: ConfigService,
  ) {}

  @Get('public')
  async getPublicConfig() {
    return publicConfigQuery(this).execute(publicConfigEnvironment(this.config));
  }
}
