import { Command } from '../../../shared/domain/command';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { AiModelPriceInput, SaveAiModelPrice } from '../../domain/services/ai-model-price-save';

interface Props {
  input: AiModelPriceInput;
  userId: string;
}

/** Sets a model's price. Calls from then on are costed with it; earlier ones keep theirs. */
export class SaveAiModelPriceCommand implements Command<Props, { id: string }> {
  constructor(
    private readonly save: SaveAiModelPrice,
    private readonly audit: CreateAuditLogEntry,
  ) {}

  async execute(props: Props): Promise<{ id: string }> {
    const price = await this.save.execute(props.input);
    await this.audit.execute({
      action: AuditAction.SYSTEM_AI_PRICE_SET,
      entityType: 'ai-model-price',
      entityId: price.getId(),
      userId: props.userId,
      workspaceId: null,
      metadata: { provider: price.provider, model: price.model, input: price.input, output: price.output, cacheRead: price.cacheRead, cacheWrite: price.cacheWrite },
      category: AuditCategory.SYSTEM,
      level: AuditLevel.INFO,
      source: 'ui',
    });
    return { id: price.getId() };
  }
}
