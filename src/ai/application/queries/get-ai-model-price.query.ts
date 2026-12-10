import { Query } from '../../../shared/domain/query';
import { AiModelPriceRates } from '../../domain/ai-price';
import { AI_PRICE_SOURCE } from '../../domain/ai-price-catalog-reduce';
import { FindAiModelPrice } from '../../domain/services/ai-model-price-find';
import { checkAiModelKey } from '../../domain/services/ai-model-price-save';

export interface AiModelPriceResponse {
  /** The price the administrator set; it wins over the published one. */
  admin: { input: number; output: number; cacheRead: number | null; cacheWrite: number | null } | null;
  /** The published price, who publishes it, the list's date and the name it knows the model by. */
  published: { rates: AiModelPriceRates; version: string; model: string; source: string } | null;
}

/** The prices known for a model, to show next to it in the AI settings. */
export class GetAiModelPriceQuery implements Query<{ provider: string; model: string }, AiModelPriceResponse> {
  constructor(private readonly findPrice: FindAiModelPrice) {}

  async execute(props: { provider: string; model: string }): Promise<AiModelPriceResponse> {
    const key = checkAiModelKey(props.provider, props.model);
    const { admin, published } = await this.findPrice.execute(key);
    return {
      admin: admin && { input: admin.input, output: admin.output, cacheRead: admin.cacheRead, cacheWrite: admin.cacheWrite },
      published: published && { ...published, source: AI_PRICE_SOURCE.name },
    };
  }
}
