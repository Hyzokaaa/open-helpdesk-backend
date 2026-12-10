import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { CreateAuditLogEntry } from '../../../../audit-log/domain/services/audit-log-create';
import { TypeOrmAuditLogRepository } from '../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { RefreshAiPricesCommand } from '../../../application/commands/refresh-ai-prices.command';
import { RefreshAiPriceCatalog } from '../../../domain/services/ai-price-catalog-refresh';
import { TypeOrmAiPriceCatalogSettingsRepository } from '../../typeorm/repositories/typeorm-ai-price-catalog-settings.repository';
import { TypeOrmAiPublishedPriceRepository } from '../../typeorm/repositories/typeorm-ai-published-price.repository';
import { ModelsDevPriceListSource } from '../../prices/models-dev-price-list-source';

/**
 * Once a day, when the installation turned it on, downloads the published AI prices. Off by default:
 * it calls a third party. Several instances only download the same list twice.
 */
@Injectable()
export class AiPriceRefreshScheduler {
  private readonly logger = new Logger(AiPriceRefreshScheduler.name);

  constructor(
    @Inject() private readonly settingsRepository: TypeOrmAiPriceCatalogSettingsRepository,
    @Inject() private readonly prices: TypeOrmAiPublishedPriceRepository,
    @Inject() private readonly source: ModelsDevPriceListSource,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
    @Inject() private readonly idGenerator: UlidGenerator,
  ) {}

  @Cron('0 30 4 * * *')
  async run(): Promise<void> {
    try {
      const command = new RefreshAiPricesCommand(
        new RefreshAiPriceCatalog(this.settingsRepository, this.prices, this.source),
        new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository),
      );
      const result = await command.execute({ userId: null });
      if (result.status === 'refreshed') this.logger.log(`AI prices refreshed: ${result.models} models (${result.version})`);
      if (result.status === 'failed') this.logger.warn(`AI prices not refreshed: ${result.error}`);
    } catch (err) {
      this.logger.error(`AI price refresh failed: ${(err as Error).message}`);
    }
  }
}
