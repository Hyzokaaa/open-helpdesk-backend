import { IdGenerator } from '../../../shared/domain/id-generator';
import { ChatCompletionResult } from '../ai.service';
import { AiCallUsage, AiCostSource } from '../ai-price';
import { AiUsageRecord } from '../entities/ai-usage-record';
import { AiFeature } from '../enums/ai-feature.enum';
import { AiUsageRecordRepository } from '../repositories/ai-usage-record.repository';
import { ResolveAiUsageCost, ResolvedAiCost } from './ai-usage-cost-resolve';

interface Props {
  workspaceId: string;
  userId: string | null;
  feature: AiFeature;
  result: ChatCompletionResult;
}

const NO_USAGE: AiCallUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, reportedCostUsd: null };

/**
 * Records what one call spent and what it cost at that moment's prices. A provider that reports no
 * usage is recorded with zero tokens, so the call still counts.
 */
export class CreateAiUsageRecord {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: AiUsageRecordRepository,
    private readonly resolveCost: ResolveAiUsageCost,
  ) {}

  async execute(props: Props): Promise<AiUsageRecord> {
    const usage = props.result.usage ?? NO_USAGE;
    // A price that cannot be looked up must not lose the call: it is kept with its tokens, unpriced
    const cost = await this.resolveCost
      .execute({ provider: props.result.provider, model: props.result.model, usage })
      .catch((): ResolvedAiCost => ({ cost: null, source: AiCostSource.UNKNOWN, price: null, priceVersion: null }));
    const record = new AiUsageRecord({
      id: this.idGenerator.create(),
      workspaceId: props.workspaceId,
      userId: props.userId,
      feature: props.feature,
      provider: props.result.provider,
      model: props.result.model,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      cacheReadTokens: usage.cacheReadTokens,
      cacheWriteTokens: usage.cacheWriteTokens,
      cost: cost.cost,
      costSource: cost.source,
      price: cost.price,
      priceVersion: cost.priceVersion,
      occurredAt: new Date(),
    });
    await this.repository.create(record);
    return record;
  }
}
