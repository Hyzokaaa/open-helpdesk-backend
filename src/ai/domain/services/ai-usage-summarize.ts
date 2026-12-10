import { DomainValidationError } from '../../../shared/domain/errors';
import { AiFeature } from '../enums/ai-feature.enum';
import { AiUsageGroupBy, AiUsageReport, AiUsageSortField, usageMonthRange } from '../ai-usage-report';
import { AiUsageRecordRepository } from '../repositories/ai-usage-record.repository';

export interface AiUsageRequest {
  /** `YYYY-MM`. */
  month: string;
  groupBy?: string;
  /** Only this workspace's calls. */
  workspaceId?: string;
  feature?: string;
  model?: string;
  search?: string;
  sortBy?: string;
  sortOrder?: string;
  page: number;
  limit: number;
}

const oneOf = <T extends string>(values: Record<string, T>, value: string | undefined, code: string): T | undefined => {
  if (value === undefined || value === '') return undefined;
  if (!(Object.values(values) as string[]).includes(value)) throw new DomainValidationError(`Unknown value "${value}"`, code);
  return value as T;
};

/** A month of AI calls, grouped by workspace, person or both. */
export class SummarizeAiUsage {
  constructor(private readonly repository: AiUsageRecordRepository) {}

  async execute(request: AiUsageRequest): Promise<AiUsageReport> {
    const { from, to } = usageMonthRange(request.month);
    const sortBy = oneOf(AiUsageSortField, request.sortBy, 'ai-usage-sort-invalid') ?? AiUsageSortField.CALLS;
    return this.repository.summarize({
      from,
      to,
      groupBy: oneOf(AiUsageGroupBy, request.groupBy, 'ai-usage-group-invalid') ?? AiUsageGroupBy.WORKSPACE,
      workspaceId: request.workspaceId || undefined,
      feature: oneOf(AiFeature, request.feature, 'ai-usage-feature-invalid'),
      model: request.model?.trim() || undefined,
      search: request.search?.trim() || undefined,
      sortBy,
      // Names A→Z, figures largest first
      sortOrder: request.sortOrder === 'asc' || request.sortOrder === 'desc' ? request.sortOrder : sortBy === AiUsageSortField.NAME ? 'asc' : 'desc',
      page: Math.max(1, request.page),
      limit: Math.min(100, Math.max(1, request.limit)),
    });
  }
}
