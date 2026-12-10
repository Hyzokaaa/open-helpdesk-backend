import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AiPriceCatalogSettings, AiPriceListOrigin } from '../../../domain/entities/ai-price-catalog-settings';
import { AiPriceCatalogSettingsRepository } from '../../../domain/repositories/ai-price-catalog-settings.repository';
import { AI_PRICE_CATALOG_SETTINGS_ID } from '../../../domain/services/ai-price-catalog-refresh';
import { AiPriceCatalogSettingsModel } from '../models/ai-price-catalog-settings.model';

@Injectable()
export class TypeOrmAiPriceCatalogSettingsRepository implements AiPriceCatalogSettingsRepository {
  constructor(
    @InjectRepository(AiPriceCatalogSettingsModel)
    private readonly repository: Repository<AiPriceCatalogSettingsModel>,
  ) {}

  async find(): Promise<AiPriceCatalogSettings | null> {
    const row = await this.repository.findOneBy({ id: AI_PRICE_CATALOG_SETTINGS_ID });
    return row
      ? new AiPriceCatalogSettings({ id: row.id, autoRefresh: row.autoRefresh, listVersion: row.listVersion, origin: row.origin as AiPriceListOrigin | null, fetchedAt: row.fetchedAt, lastAttemptAt: row.lastAttemptAt, lastError: row.lastError })
      : null;
  }

  async save(settings: AiPriceCatalogSettings): Promise<void> {
    await this.repository.save({
      id: settings.getId(),
      autoRefresh: settings.autoRefresh,
      listVersion: settings.listVersion,
      origin: settings.origin,
      fetchedAt: settings.fetchedAt,
      lastAttemptAt: settings.lastAttemptAt,
      lastError: settings.lastError,
    });
  }
}
