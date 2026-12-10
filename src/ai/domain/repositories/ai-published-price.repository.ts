import { PaginatedResult } from '../../../shared/domain/paginated-result';
import { AiModelPriceRates, AiPriceCatalog } from '../ai-price';
import { AiPriceSnapshot } from '../ai-price-catalog-reduce';

export enum AiPriceListSortField {
  MODEL = 'model',
  INPUT = 'input',
  OUTPUT = 'output',
}

export interface AiPriceListFilter {
  provider?: string;
  /** Text to find in model names. */
  search?: string;
  sortBy: AiPriceListSortField;
  sortOrder: 'asc' | 'desc';
  page: number;
  limit: number;
}

/** A model as the administrator sees it: its published price, the one set here, or both. */
export interface AiPriceListRow {
  provider: string;
  model: string;
  published: AiModelPriceRates | null;
  own: { input: number; output: number; cacheRead: number | null; cacheWrite: number | null } | null;
}

/**
 * The published prices in use, one row per model. Replaced whole by the release's list or a
 * download, never in part; the prices set by an administrator live apart and are never touched.
 */
export interface AiPublishedPriceRepository extends AiPriceCatalog {
  /** Replaces every row with the list's, in one transaction. */
  replaceAll(snapshot: AiPriceSnapshot): Promise<void>;
  /** Priced models per provider, to tell a broken download from a good one. */
  countByProvider(): Promise<Record<string, number>>;
  /** Published and administrator prices together, for Administration. */
  list(filter: AiPriceListFilter): Promise<PaginatedResult<AiPriceListRow>>;
}
