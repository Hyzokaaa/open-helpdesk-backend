import { Query } from '../../../shared/domain/query';
import { EntityNotFoundError } from '../../../shared/domain/errors';
import { WorkspaceRepository } from '../../../workspace/domain/repositories/workspace.repository';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../workspace/domain/permissions';
import { AiUsageGroupBy, AiUsageSortField, AiUsageTotals } from '../../domain/ai-usage-report';
import { SummarizeAiUsage } from '../../domain/services/ai-usage-summarize';
import { PaginatedResult } from '../../../shared/domain/paginated-result';

interface Props {
  workspaceSlug: string;
  userId: string;
  isSystemAdmin: boolean;
  month: string;
  search?: string;
  sortBy?: string;
  sortOrder?: string;
  page: number;
  limit: number;
}

/** A workspace sees its usage in tokens; what it costs the installation is not its business. */
export type WorkspaceAiUsageTotals = Omit<AiUsageTotals, 'cost' | 'unpricedCalls'>;

export interface WorkspaceAiUsageRow extends WorkspaceAiUsageTotals {
  user: { id: string | null; name: string | null; email: string | null };
}

export interface WorkspaceAiUsageReport extends PaginatedResult<WorkspaceAiUsageRow> {
  totals: WorkspaceAiUsageTotals;
}

const withoutCost = ({ cost: _cost, unpricedCalls: _unpriced, ...rest }: AiUsageTotals): WorkspaceAiUsageTotals => rest;

/** A workspace's AI usage for a month, per person and feature, for its administrators. */
export class GetWorkspaceAiUsageQuery implements Query<Props, WorkspaceAiUsageReport> {
  constructor(
    private readonly workspaceRepository: WorkspaceRepository,
    private readonly ensurePermission: EnsureWorkspacePermission,
    private readonly summarize: SummarizeAiUsage,
  ) {}

  async execute(props: Props): Promise<WorkspaceAiUsageReport> {
    const workspace = await this.workspaceRepository.findBySlug(props.workspaceSlug);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');
    await this.ensurePermission.execute({
      workspaceId: workspace.getId(),
      userId: props.userId,
      permission: PERMISSIONS.WORKSPACE_SETTINGS_MANAGE,
      isSystemAdmin: props.isSystemAdmin,
    });

    const report = await this.summarize.execute({
      month: props.month,
      groupBy: AiUsageGroupBy.USER,
      workspaceId: workspace.getId(),
      search: props.search,
      // Never by cost, which this view does not show
      sortBy: props.sortBy === AiUsageSortField.COST ? AiUsageSortField.CALLS : props.sortBy,
      sortOrder: props.sortOrder,
      page: props.page,
      limit: props.limit,
    });

    return {
      items: report.items.map(({ workspace: _workspace, user, ...totals }) => ({ ...withoutCost(totals), user: user ?? { id: null, name: null, email: null } })),
      total: report.total,
      page: report.page,
      limit: report.limit,
      totals: withoutCost(report.totals),
    };
  }
}
