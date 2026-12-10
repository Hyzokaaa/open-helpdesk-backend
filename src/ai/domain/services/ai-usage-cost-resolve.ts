import { AiCallUsage, AiCostSource, AppliedAiPrice, costOfCall, pricesForCall } from '../ai-price';
import { AiProvider } from '../enums/ai-provider.enum';
import { FindAiModelPrice } from './ai-model-price-find';

interface Props {
  provider: AiProvider;
  model: string;
  usage: AiCallUsage;
}

export interface ResolvedAiCost {
  /** USD as an exact decimal string; null when no price is known. */
  cost: string | null;
  source: AiCostSource;
  /** The prices applied; null when the provider reported the cost or none is known. */
  price: AppliedAiPrice | null;
  /** The price list's version, when the price came from it. */
  priceVersion: string | null;
}

/**
 * What one call cost, from the most exact source there is: the provider's own figure, then the price
 * the administrator set, then the published list. A model none of them knows has no cost rather
 * than a guessed one; its tokens are still recorded.
 */
export class ResolveAiUsageCost {
  constructor(private readonly findPrice: FindAiModelPrice) {}

  async execute(props: Props): Promise<ResolvedAiCost> {
    if (props.usage.reportedCostUsd !== null) {
      return { cost: props.usage.reportedCostUsd, source: AiCostSource.PROVIDER, price: null, priceVersion: null };
    }

    const { admin, published } = await this.findPrice.execute({ provider: props.provider, model: props.model });
    if (admin) {
      const price = pricesForCall(
        { input: admin.input, output: admin.output, cacheRead: admin.cacheRead ?? undefined, cacheWrite: admin.cacheWrite ?? undefined },
        props.usage,
      );
      return { cost: costOfCall(price, props.usage), source: AiCostSource.ADMIN, price, priceVersion: null };
    }
    if (published) {
      const price = pricesForCall(published.rates, props.usage);
      return { cost: costOfCall(price, props.usage), source: AiCostSource.CATALOG, price, priceVersion: published.version };
    }
    return { cost: null, source: AiCostSource.UNKNOWN, price: null, priceVersion: null };
  }
}
