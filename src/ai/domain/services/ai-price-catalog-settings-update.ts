import { AiPriceCatalogSettings } from '../entities/ai-price-catalog-settings';
import { AiPriceCatalogSettingsRepository } from '../repositories/ai-price-catalog-settings.repository';
import { emptyAiPriceCatalogSettings } from './ai-price-catalog-refresh';

/** Turns the daily refresh on or off. */
export class UpdateAiPriceCatalogSettings {
  constructor(private readonly repository: AiPriceCatalogSettingsRepository) {}

  async execute(props: { autoRefresh: boolean }): Promise<AiPriceCatalogSettings> {
    const settings = (await this.repository.find()) ?? emptyAiPriceCatalogSettings();
    settings.autoRefresh = props.autoRefresh;
    await this.repository.save(settings);
    return settings;
  }
}
