/** Prices in USD per million tokens, as providers publish them. */
export interface AiPriceRates {
  input: number;
  output: number;
  /** Absent when the source gives none: those tokens are then charged at the input price. */
  cacheRead?: number;
  cacheWrite?: number;
}

/** A model's prices, with the higher ones some models charge when the prompt is long. */
export interface AiModelPriceRates extends AiPriceRates {
  /** Each applies to a prompt longer than its threshold; the highest threshold passed wins. */
  tiers?: (AiPriceRates & { abovePromptTokens: number })[];
}

/** What one call spent, as the provider reports it. */
export interface AiCallUsage {
  /** Input not read from or written to the cache. */
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  /** The exact cost in USD, from providers that report it with the answer (OpenRouter). */
  reportedCostUsd: string | null;
}

/** Where a call's price came from. */
export enum AiCostSource {
  PROVIDER = 'provider',
  ADMIN = 'admin',
  CATALOG = 'catalog',
  UNKNOWN = 'unknown',
}

/** The prices applied to a call. */
export interface AppliedAiPrice {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

/** USD with 12 decimals, the column's scale: a millionth of a cent is still counted. */
const SCALE = 12;
/** Prices are kept to the millionth of a dollar per million tokens. */
const PRICE_UNITS = 1_000_000n;

/** The prices a call pays: the tier its prompt length reaches, missing cache prices at the input price. */
export function pricesForCall(rates: AiModelPriceRates, usage: AiCallUsage): AppliedAiPrice {
  const promptTokens = usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens;
  const tier = [...(rates.tiers ?? [])]
    .sort((a, b) => b.abovePromptTokens - a.abovePromptTokens)
    .find((t) => promptTokens > t.abovePromptTokens);
  const chosen = tier ?? rates;
  return {
    input: chosen.input,
    output: chosen.output,
    cacheRead: chosen.cacheRead ?? chosen.input,
    cacheWrite: chosen.cacheWrite ?? chosen.input,
  };
}

/** A call's cost in USD as an exact decimal string. */
export function costOfCall(price: AppliedAiPrice, usage: AiCallUsage): string {
  const units = (rate: number) => BigInt(Math.round(rate * Number(PRICE_UNITS)));
  // tokens × (millionths of a dollar per million tokens) = 10⁻¹² dollars
  const picoDollars =
    BigInt(usage.inputTokens) * units(price.input) +
    BigInt(usage.outputTokens) * units(price.output) +
    BigInt(usage.cacheReadTokens) * units(price.cacheRead) +
    BigInt(usage.cacheWriteTokens) * units(price.cacheWrite);
  return formatUsd(picoDollars);
}

/** A reported amount in USD as a decimal string at the column's scale; null when it is not a valid amount. */
export function usdFromReported(value: unknown): string | null {
  const amount = typeof value === 'string' ? Number(value) : value;
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) return null;
  return amount.toFixed(SCALE);
}

function formatUsd(picoDollars: bigint): string {
  const digits = picoDollars.toString().padStart(SCALE + 1, '0');
  return `${digits.slice(0, -SCALE)}.${digits.slice(-SCALE)}`;
}

/** A published price list, looked up by provider and model. */
export interface AiPriceCatalog {
  /** The model's prices and the list's version; null when the list does not have the model. */
  find(provider: string, model: string): Promise<{ rates: AiModelPriceRates; version: string } | null>;
}
