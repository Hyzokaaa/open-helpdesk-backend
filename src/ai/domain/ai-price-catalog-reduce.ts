import { AiModelPriceRates, AiPriceRates } from './ai-price';
import { AiProvider } from './enums/ai-provider.enum';

/** A published price list reduced to what costs a call: our provider id → model id → prices. */
export interface AiPriceSnapshot {
  /** The day it was taken, YYYY-MM-DD. */
  version: string;
  providers: Record<string, Record<string, AiModelPriceRates>>;
}

/** Where the published prices come from, shown wherever they are. MIT licence: copies keep the notice. */
export const AI_PRICE_SOURCE = {
  name: 'models.dev',
  url: 'https://models.dev/api.json',
  site: 'https://models.dev',
  licence: 'MIT License, Copyright (c) 2025 models.dev',
} as const;

/** The list shipped with each release, as a data file: the reduced list and where it came from. */
export interface AiPriceListFile extends AiPriceSnapshot {
  source: string;
  url: string;
  licence: string;
}

/** Our provider → the list's. Ollama and other servers have no market price. */
export const AI_PRICE_PROVIDERS: Partial<Record<AiProvider, string>> = {
  [AiProvider.ANTHROPIC]: 'anthropic',
  [AiProvider.OPENAI]: 'openai',
  [AiProvider.GEMINI]: 'google',
  [AiProvider.GROQ]: 'groq',
  [AiProvider.MISTRAL]: 'mistral',
  [AiProvider.OPENROUTER]: 'openrouter',
};

/** No model costs more per million tokens: a larger figure is a broken list, not a price. */
const MAX_PRICE = 100_000;

export class AiPriceListError extends Error {}

const isPrice = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_PRICE;

function rates(cost: Record<string, unknown>): AiPriceRates | null {
  if (!isPrice(cost.input) || !isPrice(cost.output)) return null;
  const row: AiPriceRates = { input: cost.input, output: cost.output };
  if (isPrice(cost.cache_read)) row.cacheRead = cost.cache_read;
  if (isPrice(cost.cache_write)) row.cacheWrite = cost.cache_write;
  return row;
}

function modelRates(cost: Record<string, unknown>): AiModelPriceRates | null {
  const base = rates(cost);
  if (!base) return null;
  const tiers = (Array.isArray(cost.tiers) ? cost.tiers : [])
    .filter((t: any) => t?.tier?.type === 'context' && Number.isInteger(t.tier.size) && t.tier.size > 0)
    .map((t: any) => ({ abovePromptTokens: t.tier.size as number, r: rates(t) }))
    .filter((t): t is { abovePromptTokens: number; r: AiPriceRates } => t.r !== null)
    .map((t) => ({ abovePromptTokens: t.abovePromptTokens, ...t.r }))
    .sort((a, b) => a.abovePromptTokens - b.abovePromptTokens);
  return tiers.length ? { ...base, tiers } : base;
}

/**
 * The published list (models.dev's format) reduced to our providers. Refuses a list that lost a
 * provider or most of its models compared to the prices there are (`previous`, models per provider):
 * a broken download must not replace good prices.
 */
export function reduceAiPriceList(catalog: unknown, version: string, previous: Record<string, number> = {}): AiPriceSnapshot {
  if (!catalog || typeof catalog !== 'object') throw new AiPriceListError('The price list is not an object');
  const providers: AiPriceSnapshot['providers'] = {};
  for (const [ours, theirs] of Object.entries(AI_PRICE_PROVIDERS)) {
    const models = (catalog as any)[theirs!]?.models;
    if (!models || typeof models !== 'object') throw new AiPriceListError(`The price list has no provider "${theirs}"`);
    const priced: Record<string, AiModelPriceRates> = {};
    for (const id of Object.keys(models).sort()) {
      const cost = models[id]?.cost;
      const found = cost && typeof cost === 'object' ? modelRates(cost) : null;
      if (found) priced[id] = found;
    }
    const count = Object.keys(priced).length;
    if (count === 0) throw new AiPriceListError(`No priced models for "${theirs}": the list's format may have changed`);
    const before = previous[ours] ?? 0;
    if (count < before / 2) throw new AiPriceListError(`"${theirs}" went from ${before} priced models to ${count}`);
    providers[ours] = priced;
  }
  return { version, providers };
}

/** How many priced models each provider has in a list. */
export function pricedModelsPerProvider(snapshot: AiPriceSnapshot): Record<string, number> {
  return Object.fromEntries(Object.entries(snapshot.providers).map(([provider, models]) => [provider, Object.keys(models).length]));
}
