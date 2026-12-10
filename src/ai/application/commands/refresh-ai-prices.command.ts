import { Command } from '../../../shared/domain/command';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { AiPriceRefreshResult, RefreshAiPriceCatalog } from '../../domain/services/ai-price-catalog-refresh';

interface Props {
  /** Who asked; null for the daily run. */
  userId: string | null;
}

/**
 * Downloads the published AI prices now: asked by an administrator (even with the daily refresh
 * off, to try it) or by the daily run. A failure is recorded; the daily run's successes are not, as
 * they would fill the log.
 */
export class RefreshAiPricesCommand implements Command<Props, AiPriceRefreshResult> {
  constructor(
    private readonly refresh: RefreshAiPriceCatalog,
    private readonly audit: CreateAuditLogEntry,
  ) {}

  async execute(props: Props): Promise<AiPriceRefreshResult> {
    const result = await this.refresh.execute({ evenIfOff: props.userId !== null });
    if (result.status === 'off' || (result.status === 'refreshed' && props.userId === null)) return result;
    await this.audit.execute({
      action: AuditAction.SYSTEM_AI_PRICES_REFRESHED,
      entityType: 'system',
      entityId: 'ai-price-catalog',
      userId: props.userId,
      workspaceId: null,
      metadata: result,
      category: AuditCategory.SYSTEM,
      level: result.status === 'failed' ? AuditLevel.WARNING : AuditLevel.INFO,
      source: props.userId ? 'ui' : 'system',
    });
    return result;
  }
}
