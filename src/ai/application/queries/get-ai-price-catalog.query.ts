import { Query } from '../../../shared/domain/query';
import { AI_PRICE_SOURCE } from '../../domain/ai-price-catalog-reduce';
import { AiPriceListOrigin } from '../../domain/entities/ai-price-catalog-settings';
import { AiPriceCatalogSettingsRepository } from '../../domain/repositories/ai-price-catalog-settings.repository';

export interface AiPriceCatalogResponse {
  /** Where the published prices come from, to say so next to them. */
  source: { name: string; site: string; licence: string };
  autoRefresh: boolean;
  /** The date of the list in use, and whether it came with this version or was downloaded since. */
  listVersion: string | null;
  origin: AiPriceListOrigin | null;
  /** The date of the list shipped with the installed version. */
  releaseVersion: string;
  fetchedAt: Date | null;
  lastAttemptAt: Date | null;
  lastError: string | null;
}

/** Where the published AI prices in use come from, for Administration. */
export class GetAiPriceCatalogQuery implements Query<void, AiPriceCatalogResponse> {
  constructor(
    private readonly repository: AiPriceCatalogSettingsRepository,
    private readonly releaseVersion: string,
  ) {}

  async execute(): Promise<AiPriceCatalogResponse> {
    const settings = await this.repository.find();
    return {
      source: { name: AI_PRICE_SOURCE.name, site: AI_PRICE_SOURCE.site, licence: AI_PRICE_SOURCE.licence },
      autoRefresh: settings?.autoRefresh ?? false,
      listVersion: settings?.listVersion ?? null,
      origin: settings?.origin ?? null,
      releaseVersion: this.releaseVersion,
      fetchedAt: settings?.fetchedAt ?? null,
      lastAttemptAt: settings?.lastAttemptAt ?? null,
      lastError: settings?.lastError ?? null,
    };
  }
}
