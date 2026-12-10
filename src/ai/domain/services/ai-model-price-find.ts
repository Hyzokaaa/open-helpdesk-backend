import { AiModelPriceRates, AiPriceCatalog } from '../ai-price';
import { AiModelPrice } from '../entities/ai-model-price';
import { AiProvider } from '../enums/ai-provider.enum';
import { AiModelPriceRepository } from '../repositories/ai-model-price.repository';

export interface FoundAiModelPrice {
  /** The price the administrator set, which wins. */
  admin: AiModelPrice | null;
  /** The published price, with the list's version and the name the list knows the model by. */
  published: { rates: AiModelPriceRates; version: string; model: string } | null;
}

/** The prices known for a model: the administrator's and the published one. */
export class FindAiModelPrice {
  constructor(
    private readonly adminPrices: AiModelPriceRepository,
    private readonly catalog: AiPriceCatalog,
  ) {}

  async execute(props: { provider: AiProvider; model: string }): Promise<FoundAiModelPrice> {
    const admin = await this.adminPrices.findByModel(props.provider, props.model.trim());
    let published: FoundAiModelPrice['published'] = null;
    for (const id of catalogIds(props.model)) {
      const found = await this.catalog.find(props.provider, id);
      if (found) {
        published = { ...found, model: id };
        break;
      }
    }
    return { admin, published };
  }
}

/**
 * The names a model may have in the published list, most exact first: as typed, without Gemini's
 * `models/` prefix, in lower case, and without a release date (`claude-haiku-4-5-20251001`).
 * Never a looser match: a wrong model would give a wrong price with no warning.
 */
export function catalogIds(model: string): string[] {
  const typed = model.trim();
  const bare = typed.replace(/^models\//, '');
  const lower = bare.toLowerCase();
  const undated = lower.replace(/-\d{8}$/, '');
  return [...new Set([typed, bare, lower, undated])].filter(Boolean);
}
