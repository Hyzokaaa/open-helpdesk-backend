import { Injectable } from '@nestjs/common';
import { publicHttpRequest } from '../../../shared/infrastructure/public-http-request';
import { AI_PRICE_SOURCE } from '../../domain/ai-price-catalog-reduce';
import { AiPriceListSource } from '../../domain/services/ai-price-catalog-refresh';

/** The full list is several megabytes and grows with each model published. */
const MAX_BYTES = 32 * 1024 * 1024;
const TIMEOUT_MS = 60_000;

/** Downloads the published list: a plain GET to a fixed public address, sending nothing of ours. */
@Injectable()
export class ModelsDevPriceListSource implements AiPriceListSource {
  async fetch(): Promise<unknown> {
    const res = await publicHttpRequest(AI_PRICE_SOURCE.url, { method: 'GET', headers: { Accept: 'application/json' }, timeoutMs: TIMEOUT_MS, maxBytes: MAX_BYTES });
    if (res.status !== 200) throw new Error(`${AI_PRICE_SOURCE.url} answered ${res.status}`);
    try {
      return JSON.parse(res.body.toString('utf8'));
    } catch {
      throw new Error(`${AI_PRICE_SOURCE.url} did not answer JSON`);
    }
  }
}
