import { AiCallUsage, AiCostSource, costOfCall, pricesForCall } from '../../../../src/ai/domain/ai-price';
import { ResolveAiUsageCost } from '../../../../src/ai/domain/services/ai-usage-cost-resolve';
import { catalogIds, FindAiModelPrice } from '../../../../src/ai/domain/services/ai-model-price-find';
import { AiModelPrice } from '../../../../src/ai/domain/entities/ai-model-price';
import { AiProvider } from '../../../../src/ai/domain/enums/ai-provider.enum';
import { MockAiPublishedPriceRepository } from '../../../mocks/mock-ai-published-price.repository';
import { compatibleUsage } from '../../../../src/ai/infrastructure/openai-compatible-ai.service';
import { MockAiModelPriceRepository } from '../../../mocks/mock-ai-model-price.repository';
import { MockAiUsageRecordRepository } from '../../../mocks/mock-ai-usage-record.repository';
import { FakeIdGenerator } from '../../../mocks/fake-id-generator';
import { CreateAiUsageRecord } from '../../../../src/ai/domain/services/ai-usage-record-create';
import { AiFeature } from '../../../../src/ai/domain/enums/ai-feature.enum';

const usage = (over: Partial<AiCallUsage> = {}): AiCallUsage => ({
  inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, reportedCostUsd: null, ...over,
});

const catalog = MockAiPublishedPriceRepository.with({
  version: '2026-12-05',
  providers: {
    anthropic: {
      'claude-haiku-5-5': {
        input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125,
        tiers: [{ abovePromptTokens: 100000, input: 0.5, output: 2.5, cacheRead: 0.05, cacheWrite: 0.625 }],
      },
      'claude-haiku-4-5': { input: 1, output: 5, cacheRead: 0.1, cacheWrite: 1.25 },
    },
    gemini: { 'gemini-2.5-pro': { input: 1.25, output: 10 } },
  },
});

describe('the cost of a call', () => {
  it('is exact, to the millionth of a cent', () => {
    const call = usage({ inputTokens: 120, outputTokens: 30 });
    expect(costOfCall(pricesForCall({ input: 0.1, output: 0.5 }, call), call)).toBe('0.000027000000');
  });

  it('charges cache reads and writes at their own prices', () => {
    const call = usage({ inputTokens: 1000, outputTokens: 1000, cacheReadTokens: 1000, cacheWriteTokens: 1000 });
    // 1000 × (1 + 5 + 0.1 + 1.25) per million
    expect(costOfCall(pricesForCall({ input: 1, output: 5, cacheRead: 0.1, cacheWrite: 1.25 }, call), call)).toBe('0.007350000000');
  });

  it('charges cache tokens at the input price when the list has no cache price', () => {
    const call = usage({ cacheReadTokens: 10, cacheWriteTokens: 10 });
    expect(pricesForCall({ input: 2, output: 8 }, call)).toEqual({ input: 2, output: 8, cacheRead: 2, cacheWrite: 2 });
  });

  it('pays the higher prices once the whole prompt, cache included, passes the threshold', () => {
    const rates = { input: 0.1, output: 0.5, tiers: [{ abovePromptTokens: 100000, input: 0.5, output: 2.5 }] };
    expect(pricesForCall(rates, usage({ inputTokens: 100000 })).input).toBe(0.1);
    expect(pricesForCall(rates, usage({ inputTokens: 60000, cacheReadTokens: 40001 })).input).toBe(0.5);
  });
});

describe('ResolveAiUsageCost', () => {
  let adminPrices: MockAiModelPriceRepository;
  let resolve: ResolveAiUsageCost;

  beforeEach(() => {
    adminPrices = new MockAiModelPriceRepository();
    resolve = new ResolveAiUsageCost(new FindAiModelPrice(adminPrices, catalog));
  });

  it('takes the cost the provider reported over any price', async () => {
    const result = await resolve.execute({ provider: AiProvider.OPENROUTER, model: 'anthropic/claude-haiku-5-5', usage: usage({ inputTokens: 5, reportedCostUsd: '0.000123000000' }) });
    expect(result).toEqual({ cost: '0.000123000000', source: AiCostSource.PROVIDER, price: null, priceVersion: null });
  });

  it('takes the price the administrator set over the published one', async () => {
    await adminPrices.save(new AiModelPrice({ id: 'p1', provider: AiProvider.ANTHROPIC, model: 'claude-haiku-5-5', input: 0, output: 0, cacheRead: null, cacheWrite: null }));
    const result = await resolve.execute({ provider: AiProvider.ANTHROPIC, model: 'claude-haiku-5-5', usage: usage({ inputTokens: 1000, outputTokens: 1000 }) });
    expect(result).toEqual({ cost: '0.000000000000', source: AiCostSource.ADMIN, price: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, priceVersion: null });
  });

  it('prices from the published list and keeps its version', async () => {
    const result = await resolve.execute({ provider: AiProvider.ANTHROPIC, model: 'claude-haiku-4-5-20251001', usage: usage({ inputTokens: 1000000 }) });
    expect(result).toMatchObject({ cost: '1.000000000000', source: AiCostSource.CATALOG, priceVersion: '2026-12-05' });
  });

  it('finds a Gemini model named with its models/ prefix', async () => {
    const result = await resolve.execute({ provider: AiProvider.GEMINI, model: 'models/gemini-2.5-pro', usage: usage({ outputTokens: 1000000 }) });
    expect(result.cost).toBe('10.000000000000');
  });

  it('leaves a model nobody prices without a cost, never a guessed one', async () => {
    const result = await resolve.execute({ provider: AiProvider.OLLAMA, model: 'llama3.2', usage: usage({ inputTokens: 10 }) });
    expect(result).toEqual({ cost: null, source: AiCostSource.UNKNOWN, price: null, priceVersion: null });
  });

  it('does not take another provider\'s price for a model of the same name', async () => {
    const result = await resolve.execute({ provider: AiProvider.OPENAI_COMPATIBLE, model: 'claude-haiku-5-5', usage: usage({ inputTokens: 10 }) });
    expect(result.source).toBe(AiCostSource.UNKNOWN);
  });
});

describe('catalogIds', () => {
  it('tries the exact name first and never a looser one than the undated name', () => {
    expect(catalogIds(' models/Claude-Haiku-4-5-20251001 ')).toEqual([
      'models/Claude-Haiku-4-5-20251001', 'Claude-Haiku-4-5-20251001', 'claude-haiku-4-5-20251001', 'claude-haiku-4-5',
    ]);
  });
});

describe('compatibleUsage', () => {
  it('separates the cached tokens that prompt_tokens includes', () => {
    expect(compatibleUsage({ prompt_tokens: 100, completion_tokens: 20, prompt_tokens_details: { cached_tokens: 60 } }, AiProvider.OPENAI))
      .toEqual({ inputTokens: 40, outputTokens: 20, cacheReadTokens: 60, cacheWriteTokens: 0, reportedCostUsd: null });
  });

  it('keeps the cost OpenRouter reports, and only OpenRouter\'s', () => {
    const block = { prompt_tokens: 10, completion_tokens: 2, cost: 0.00042 };
    expect(compatibleUsage(block, AiProvider.OPENROUTER).reportedCostUsd).toBe('0.000420000000');
    expect(compatibleUsage(block, AiProvider.OPENAI_COMPATIBLE).reportedCostUsd).toBeNull();
  });

  it('ignores counts that are not numbers', () => {
    expect(compatibleUsage({ prompt_tokens: 'x', completion_tokens: -3 }, AiProvider.GROQ))
      .toEqual({ inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, reportedCostUsd: null });
  });
});

describe('recording a call whose price cannot be looked up', () => {
  it('keeps the call and its tokens, without a cost', async () => {
    const records = new MockAiUsageRecordRepository();
    const failing = new MockAiModelPriceRepository();
    failing.findByModel = async () => { throw new Error('database down'); };
    const create = new CreateAiUsageRecord(new FakeIdGenerator(), records, new ResolveAiUsageCost(new FindAiModelPrice(failing, catalog)));

    await create.execute({ workspaceId: 'ws', userId: 'u', feature: AiFeature.IMPROVE, result: { content: 'x', provider: AiProvider.ANTHROPIC, model: 'claude-haiku-5-5', usage: usage({ inputTokens: 7, outputTokens: 3 }) } });

    expect(records.records).toHaveLength(1);
    expect(records.records[0]).toMatchObject({ inputTokens: 7, outputTokens: 3, cost: null, costSource: AiCostSource.UNKNOWN });
  });
});
