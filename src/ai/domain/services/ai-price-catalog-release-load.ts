import { AiPriceListOrigin } from '../entities/ai-price-catalog-settings';
import { AiPriceCatalogSettingsRepository } from '../repositories/ai-price-catalog-settings.repository';
import { AiPublishedPriceRepository } from '../repositories/ai-published-price.repository';
import { AiPriceSnapshot } from '../ai-price-catalog-reduce';
import { emptyAiPriceCatalogSettings } from './ai-price-catalog-refresh';

/**
 * Puts the list shipped with the installed version in place when it is newer than the one in use,
 * so a new installation has prices from the start, with no download. Never goes back to an older
 * list, such as after a download newer than the release.
 */
export class LoadReleaseAiPrices {
  constructor(
    private readonly settingsRepository: AiPriceCatalogSettingsRepository,
    private readonly prices: AiPublishedPriceRepository,
  ) {}

  async execute(release: AiPriceSnapshot): Promise<{ loaded: boolean }> {
    const settings = (await this.settingsRepository.find()) ?? emptyAiPriceCatalogSettings();
    if (settings.listVersion && settings.listVersion >= release.version) return { loaded: false };
    await this.prices.replaceAll(release);
    settings.listVersion = release.version;
    settings.origin = AiPriceListOrigin.RELEASE;
    await this.settingsRepository.save(settings);
    return { loaded: true };
  }
}
