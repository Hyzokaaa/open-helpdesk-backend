import { Command } from '../../../shared/domain/command';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { UpdateAiPriceCatalogSettings } from '../../domain/services/ai-price-catalog-settings-update';

interface Props {
  autoRefresh: boolean;
  userId: string;
}

/** Turns the daily refresh of published AI prices on or off. */
export class SetAiPriceAutoRefreshCommand implements Command<Props, void> {
  constructor(
    private readonly update: UpdateAiPriceCatalogSettings,
    private readonly audit: CreateAuditLogEntry,
  ) {}

  async execute(props: Props): Promise<void> {
    await this.update.execute({ autoRefresh: props.autoRefresh });
    await this.audit.execute({
      action: AuditAction.SYSTEM_AI_PRICES_AUTO_REFRESH_SET,
      entityType: 'system',
      entityId: 'ai-price-catalog',
      userId: props.userId,
      workspaceId: null,
      metadata: { autoRefresh: props.autoRefresh },
      category: AuditCategory.SYSTEM,
      level: AuditLevel.INFO,
      source: 'ui',
    });
  }
}
