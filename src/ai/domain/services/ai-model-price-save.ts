import { IdGenerator } from '../../../shared/domain/id-generator';
import { DomainValidationError } from '../../../shared/domain/errors';
import { AiModelPrice } from '../entities/ai-model-price';
import { AiProvider, isAiProvider } from '../enums/ai-provider.enum';
import { AiModelPriceRepository } from '../repositories/ai-model-price.repository';

export interface AiModelPriceInput {
  provider: string;
  model: string;
  /** USD per million tokens. */
  input: number;
  output: number;
  cacheRead?: number | null;
  cacheWrite?: number | null;
}

/** No model costs this much per million tokens: a typo, not a price. */
const MAX_PRICE = 100_000;

function checkPrice(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > MAX_PRICE) {
    throw new DomainValidationError(`The ${field} price must be a number from 0 to ${MAX_PRICE}`, 'ai-price-invalid');
  }
  // Kept to the millionth of a dollar, the column's scale
  return Math.round(value * 1_000_000) / 1_000_000;
}

function checkOptionalPrice(value: unknown, field: string): number | null {
  return value === null || value === undefined ? null : checkPrice(value, field);
}

export function checkAiModelKey(provider: string, model: string): { provider: AiProvider; model: string } {
  if (!isAiProvider(provider)) throw new DomainValidationError('Unknown AI provider', 'ai-unknown-provider');
  const trimmed = model?.trim();
  if (!trimmed) throw new DomainValidationError('Choose a model', 'ai-model-required');
  return { provider, model: trimmed };
}

/** Sets the price of one model, replacing the one set before. */
export class SaveAiModelPrice {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: AiModelPriceRepository,
  ) {}

  async execute(input: AiModelPriceInput): Promise<AiModelPrice> {
    const key = checkAiModelKey(input.provider, input.model);
    const existing = await this.repository.findByModel(key.provider, key.model);
    const price = new AiModelPrice({
      id: existing?.getId() ?? this.idGenerator.create(),
      ...key,
      input: checkPrice(input.input, 'input'),
      output: checkPrice(input.output, 'output'),
      cacheRead: checkOptionalPrice(input.cacheRead, 'cache read'),
      cacheWrite: checkOptionalPrice(input.cacheWrite, 'cache write'),
    });
    await this.repository.save(price);
    return price;
  }
}
