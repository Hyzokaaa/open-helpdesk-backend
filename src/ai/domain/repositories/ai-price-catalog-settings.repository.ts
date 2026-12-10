import { AiPriceCatalogSettings } from '../entities/ai-price-catalog-settings';

export interface AiPriceCatalogSettingsRepository {
  find(): Promise<AiPriceCatalogSettings | null>;
  save(settings: AiPriceCatalogSettings): Promise<void>;
}
