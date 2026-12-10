import { DomainValidationError } from '../../shared/domain/errors';
import { PaginatedResult } from '../../shared/domain/paginated-result';
import { AiFeature } from './enums/ai-feature.enum';

/** How the month's calls are grouped. */
export enum AiUsageGroupBy {
  WORKSPACE = 'workspace',
  USER = 'user',
  WORKSPACE_USER = 'workspace-user',
}

export enum AiUsageSortField {
  NAME = 'name',
  CALLS = 'calls',
  INPUT_TOKENS = 'inputTokens',
  OUTPUT_TOKENS = 'outputTokens',
  COST = 'cost',
}

export interface AiUsageTotals {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  /** Read from and written to the cache: priced apart from input. */
  cacheTokens: number;
  /** USD, exact decimal string; the sum of the calls that have a price. */
  cost: string;
  /** Calls recorded without a price (a model nobody priced). */
  unpricedCalls: number;
  /** Calls and tokens per feature (improve, translate). */
  features: Record<AiFeature, { calls: number; tokens: number }>;
}

export interface AiUsageRow extends AiUsageTotals {
  /** Null when grouping by person only. */
  workspace: { id: string; name: string | null } | null;
  /** Null when grouping by workspace only; a call without a person has `id: null`. */
  user: { id: string | null; name: string | null; email: string | null } | null;
}

export interface AiUsageReport extends PaginatedResult<AiUsageRow> {
  totals: AiUsageTotals;
  /** The models used that month, to filter by. */
  models: string[];
}

export interface AiUsageFilter {
  /** Inclusive start and exclusive end, UTC. */
  from: Date;
  to: Date;
  groupBy: AiUsageGroupBy;
  workspaceId?: string;
  feature?: AiFeature;
  model?: string;
  /** Text to find in workspace names, or people's names and emails, depending on the grouping. */
  search?: string;
  sortBy: AiUsageSortField;
  sortOrder: 'asc' | 'desc';
  page: number;
  limit: number;
}

/** A month (`YYYY-MM`) as the UTC range its calls fall in. */
export function usageMonthRange(month: string): { from: Date; to: Date } {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month ?? '');
  if (!match) throw new DomainValidationError('The month must look like 2026-12', 'ai-usage-month-invalid');
  const year = Number(match[1]);
  const index = Number(match[2]) - 1;
  return { from: new Date(Date.UTC(year, index, 1)), to: new Date(Date.UTC(year, index + 1, 1)) };
}
