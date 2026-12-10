import { AiPriceListFile } from '../../domain/ai-price-catalog-reduce';
import * as releaseList from './ai-prices.json';

/**
 * The published prices shipped with this version (scripts/update-ai-prices.ts, from models.dev,
 * MIT: see ai-prices.LICENSE). Loaded into the database on start when newer than the list in use.
 */
export const RELEASE_AI_PRICES = releaseList as unknown as AiPriceListFile;
