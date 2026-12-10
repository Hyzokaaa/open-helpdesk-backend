import { Id } from '../../../shared/domain/id';
import { AiCostSource, AppliedAiPrice } from '../ai-price';
import { AiFeature } from '../enums/ai-feature.enum';
import { AiProvider } from '../enums/ai-provider.enum';

interface Props {
  id: string;
  workspaceId: string;
  /** Who asked; null for calls no person made. */
  userId: string | null;
  feature: AiFeature;
  provider: AiProvider;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  /** USD as an exact decimal string; null when no price was known. */
  cost: string | null;
  costSource: AiCostSource;
  /** The prices applied, kept so a later price change leaves the record as it was. */
  price: AppliedAiPrice | null;
  priceVersion: string | null;
  /** When it happened: usage is counted and billed by month. */
  occurredAt: Date;
}

/** One call to the AI and what it spent, so usage can be shown and billed per workspace and person. */
export class AiUsageRecord {
  readonly id: Id;
  workspaceId: string;
  userId: string | null;
  feature: AiFeature;
  provider: AiProvider;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  cost: string | null;
  costSource: AiCostSource;
  price: AppliedAiPrice | null;
  priceVersion: string | null;
  occurredAt: Date;

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.workspaceId = props.workspaceId;
    this.userId = props.userId;
    this.feature = props.feature;
    this.provider = props.provider;
    this.model = props.model;
    this.inputTokens = props.inputTokens;
    this.outputTokens = props.outputTokens;
    this.cacheReadTokens = props.cacheReadTokens;
    this.cacheWriteTokens = props.cacheWriteTokens;
    this.cost = props.cost;
    this.costSource = props.costSource;
    this.price = props.price;
    this.priceVersion = props.priceVersion;
    this.occurredAt = props.occurredAt;
  }

  getId(): string {
    return this.id.get();
  }
}
