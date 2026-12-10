import { PaginatedResult } from '../../src/shared/domain/paginated-result';
import { AiModelPriceRates } from '../../src/ai/domain/ai-price';
import { AiPriceSnapshot, pricedModelsPerProvider } from '../../src/ai/domain/ai-price-catalog-reduce';
import { AiPriceListFilter, AiPriceListRow, AiPublishedPriceRepository } from '../../src/ai/domain/repositories/ai-published-price.repository';

/** The published prices in memory: the list in use, replaced whole like the table. */
export class MockAiPublishedPriceRepository implements AiPublishedPriceRepository {
  snapshot: AiPriceSnapshot = { version: '', providers: {} };
  replaced = 0;

  static with(snapshot: AiPriceSnapshot): MockAiPublishedPriceRepository {
    const repository = new MockAiPublishedPriceRepository();
    repository.snapshot = snapshot;
    return repository;
  }

  async find(provider: string, model: string): Promise<{ rates: AiModelPriceRates; version: string } | null> {
    const rates = this.snapshot.providers[provider]?.[model];
    return rates ? { rates, version: this.snapshot.version } : null;
  }

  async replaceAll(snapshot: AiPriceSnapshot): Promise<void> {
    this.snapshot = snapshot;
    this.replaced++;
  }

  async countByProvider(): Promise<Record<string, number>> {
    return pricedModelsPerProvider(this.snapshot);
  }

  async list(filter: AiPriceListFilter): Promise<PaginatedResult<AiPriceListRow>> {
    const items = Object.entries(this.snapshot.providers)
      .filter(([provider]) => !filter.provider || provider === filter.provider)
      .flatMap(([provider, models]) => Object.entries(models).map(([model, published]) => ({ provider, model, published, own: null })))
      .filter((row) => !filter.search || row.model.includes(filter.search));
    const start = (filter.page - 1) * filter.limit;
    return { items: items.slice(start, start + filter.limit), total: items.length, page: filter.page, limit: filter.limit };
  }
}
