import { AiPriceCatalogSettings, AiPriceListOrigin } from '../entities/ai-price-catalog-settings';
import { AiPriceCatalogSettingsRepository } from '../repositories/ai-price-catalog-settings.repository';
import { AiPublishedPriceRepository } from '../repositories/ai-published-price.repository';
import { AiPriceSnapshot, pricedModelsPerProvider, reduceAiPriceList } from '../ai-price-catalog-reduce';

/** Where the published list is downloaded from. */
export interface AiPriceListSource {
  fetch(): Promise<unknown>;
}

/** The single row's id. */
export const AI_PRICE_CATALOG_SETTINGS_ID = 'installation';

export type AiPriceRefreshResult =
  | { status: 'off' }
  | { status: 'refreshed'; version: string; models: number }
  | { status: 'failed'; error: string };

export function emptyAiPriceCatalogSettings(): AiPriceCatalogSettings {
  return new AiPriceCatalogSettings({
    id: AI_PRICE_CATALOG_SETTINGS_ID, autoRefresh: false, listVersion: null, origin: null, fetchedAt: null, lastAttemptAt: null, lastError: null,
  });
}

const modelCount = (snapshot: AiPriceSnapshot) => Object.values(pricedModelsPerProvider(snapshot)).reduce((n, c) => n + c, 0);

/**
 * Downloads the published prices and puts them in place of the ones there are, when the daily
 * download is on or an administrator asks. A failed or suspicious download changes nothing and
 * records why.
 */
export class RefreshAiPriceCatalog {
  constructor(
    private readonly settingsRepository: AiPriceCatalogSettingsRepository,
    private readonly prices: AiPublishedPriceRepository,
    private readonly source: AiPriceListSource,
  ) {}

  async execute(props: { now?: Date; evenIfOff?: boolean } = {}): Promise<AiPriceRefreshResult> {
    const now = props.now ?? new Date();
    const settings = (await this.settingsRepository.find()) ?? emptyAiPriceCatalogSettings();
    if (!settings.autoRefresh && !props.evenIfOff) return { status: 'off' };

    settings.lastAttemptAt = now;
    try {
      const snapshot = reduceAiPriceList(await this.source.fetch(), now.toISOString().slice(0, 10), await this.prices.countByProvider());
      await this.prices.replaceAll(snapshot);
      settings.listVersion = snapshot.version;
      settings.origin = AiPriceListOrigin.DOWNLOADED;
      settings.fetchedAt = now;
      settings.lastError = null;
      await this.settingsRepository.save(settings);
      return { status: 'refreshed', version: snapshot.version, models: modelCount(snapshot) };
    } catch (error) {
      settings.lastError = (error instanceof Error ? error.message : String(error)).slice(0, 500);
      await this.settingsRepository.save(settings);
      return { status: 'failed', error: settings.lastError };
    }
  }
}
