import { Inject, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { LoadReleaseAiPrices } from '../../../domain/services/ai-price-catalog-release-load';
import { TypeOrmAiPriceCatalogSettingsRepository } from '../../typeorm/repositories/typeorm-ai-price-catalog-settings.repository';
import { TypeOrmAiPublishedPriceRepository } from '../../typeorm/repositories/typeorm-ai-published-price.repository';
import { RELEASE_AI_PRICES } from '../../prices/release-ai-prices';

/** On start, puts the prices shipped with this version in place when they are newer than those in use. */
@Injectable()
export class AiPriceReleaseLoader implements OnApplicationBootstrap {
  private readonly logger = new Logger(AiPriceReleaseLoader.name);

  constructor(
    @Inject() private readonly settingsRepository: TypeOrmAiPriceCatalogSettingsRepository,
    @Inject() private readonly prices: TypeOrmAiPublishedPriceRepository,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      const { loaded } = await new LoadReleaseAiPrices(this.settingsRepository, this.prices).execute(RELEASE_AI_PRICES);
      if (loaded) this.logger.log(`AI prices of ${RELEASE_AI_PRICES.version} loaded`);
    } catch (err) {
      // Calls are still recorded, without a cost, until the prices load
      this.logger.error(`AI prices could not be loaded: ${(err as Error).message}`);
    }
  }
}
