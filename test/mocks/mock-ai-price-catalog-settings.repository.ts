import { AiPriceCatalogSettings } from '../../src/ai/domain/entities/ai-price-catalog-settings';
import { AiPriceCatalogSettingsRepository } from '../../src/ai/domain/repositories/ai-price-catalog-settings.repository';

export class MockAiPriceCatalogSettingsRepository implements AiPriceCatalogSettingsRepository {
  settings: AiPriceCatalogSettings | null = null;

  async find(): Promise<AiPriceCatalogSettings | null> {
    return this.settings;
  }

  async save(settings: AiPriceCatalogSettings): Promise<void> {
    this.settings = settings;
  }
}
