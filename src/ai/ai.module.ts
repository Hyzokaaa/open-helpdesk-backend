import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AI_SERVICE } from './ai.constants';
import { ConfiguredAIService } from './infrastructure/configured-ai.service';
import { ProviderAiClientFactory } from './infrastructure/provider-ai-client-factory';
import { ProviderAiModelSource } from './infrastructure/provider-ai-model-source';
import { AIController } from './infrastructure/nest/controllers/ai.controller';
import { AiUsageController } from './infrastructure/nest/controllers/ai-usage.controller';
import { SystemAiSettingsController } from './infrastructure/nest/controllers/system-ai-settings.controller';
import { AiUsageModel } from './infrastructure/typeorm/models/ai-usage.model';
import { AiUsageRecordModel } from './infrastructure/typeorm/models/ai-usage-record.model';
import { TypeOrmAiUsageRecordRepository } from './infrastructure/typeorm/repositories/typeorm-ai-usage-record.repository';
import { AiModelPriceModel } from './infrastructure/typeorm/models/ai-model-price.model';
import { TypeOrmAiModelPriceRepository } from './infrastructure/typeorm/repositories/typeorm-ai-model-price.repository';
import { AiPublishedPriceModel } from './infrastructure/typeorm/models/ai-published-price.model';
import { TypeOrmAiPublishedPriceRepository } from './infrastructure/typeorm/repositories/typeorm-ai-published-price.repository';
import { AiPriceReleaseLoader } from './infrastructure/nest/services/ai-price-release.loader';
import { ModelsDevPriceListSource } from './infrastructure/prices/models-dev-price-list-source';
import { AiPriceCatalogSettingsModel } from './infrastructure/typeorm/models/ai-price-catalog-settings.model';
import { TypeOrmAiPriceCatalogSettingsRepository } from './infrastructure/typeorm/repositories/typeorm-ai-price-catalog-settings.repository';
import { AiPriceRefreshScheduler } from './infrastructure/nest/services/ai-price-refresh.scheduler';
import { SystemAiSettingsModel } from './infrastructure/typeorm/models/system-ai-settings.model';
import { TypeOrmAiUsageRepository } from './infrastructure/typeorm/repositories/typeorm-ai-usage.repository';
import { TypeOrmSystemAiSettingsRepository } from './infrastructure/typeorm/repositories/typeorm-system-ai-settings.repository';
import { WorkspaceModule } from '../workspace/workspace.module';
import { SharedModule } from '../shared/shared.module';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { TicketModule } from '../ticket/ticket.module';

/**
 * AI features (improve and translate a reply). Always loaded: the provider is set in
 * Administration and read on every call, so the features appear and go without a restart.
 */
@Module({
  imports: [TypeOrmModule.forFeature([AiUsageModel, AiUsageRecordModel, AiModelPriceModel, AiPublishedPriceModel, AiPriceCatalogSettingsModel, SystemAiSettingsModel]), SharedModule, AuditLogModule, WorkspaceModule, TicketModule],
  controllers: [AIController, SystemAiSettingsController, AiUsageController],
  providers: [
    TypeOrmAiUsageRepository,
    TypeOrmAiUsageRecordRepository,
    TypeOrmAiModelPriceRepository,
    TypeOrmAiPriceCatalogSettingsRepository,
    TypeOrmAiPublishedPriceRepository,
    AiPriceReleaseLoader,
    ModelsDevPriceListSource,
    AiPriceRefreshScheduler,
    TypeOrmSystemAiSettingsRepository,
    ProviderAiClientFactory,
    ProviderAiModelSource,
    { provide: AI_SERVICE, useClass: ConfiguredAIService },
  ],
  exports: [AI_SERVICE, TypeOrmAiUsageRepository, TypeOrmAiUsageRecordRepository, TypeOrmAiModelPriceRepository, TypeOrmAiPublishedPriceRepository, TypeOrmSystemAiSettingsRepository],
})
export class AIModule {}
