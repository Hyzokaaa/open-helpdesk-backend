import { Command } from '../../../shared/domain/command';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { AiModelPriceRepository } from '../../domain/repositories/ai-model-price.repository';
import { checkAiModelKey } from '../../domain/services/ai-model-price-save';

interface Props {
  provider: string;
  model: string;
  userId: string;
}

/** Removes a model's price: its calls are costed with the published price again, if there is one. */
export class DeleteAiModelPriceCommand implements Command<Props, void> {
  constructor(
    private readonly repository: AiModelPriceRepository,
    private readonly audit: CreateAuditLogEntry,
  ) {}

  async execute(props: Props): Promise<void> {
    const key = checkAiModelKey(props.provider, props.model);
    const existing = await this.repository.findByModel(key.provider, key.model);
    if (!existing) return;
    await this.repository.delete(existing.getId());
    await this.audit.execute({
      action: AuditAction.SYSTEM_AI_PRICE_REMOVED,
      entityType: 'ai-model-price',
      entityId: existing.getId(),
      userId: props.userId,
      workspaceId: null,
      metadata: { provider: existing.provider, model: existing.model },
      category: AuditCategory.SYSTEM,
      level: AuditLevel.INFO,
      source: 'ui',
    });
  }
}
