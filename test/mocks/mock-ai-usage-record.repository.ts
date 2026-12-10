import { AiUsageRecord } from '../../src/ai/domain/entities/ai-usage-record';
import { AiUsageRecordRepository } from '../../src/ai/domain/repositories/ai-usage-record.repository';
import { AiUsageFilter, AiUsageGroupBy, AiUsageReport, AiUsageRow, AiUsageTotals } from '../../src/ai/domain/ai-usage-report';
import { AiFeature } from '../../src/ai/domain/enums/ai-feature.enum';

/** Groups in memory without names or sorting: the SQL itself is checked against Postgres. */
export class MockAiUsageRecordRepository implements AiUsageRecordRepository {
  records: AiUsageRecord[] = [];
  failWith: Error | null = null;
  filters: AiUsageFilter[] = [];

  async create(record: AiUsageRecord): Promise<void> {
    if (this.failWith) throw this.failWith;
    this.records.push(record);
  }

  async summarize(filter: AiUsageFilter): Promise<AiUsageReport> {
    this.filters.push(filter);
    const matching = this.records.filter((r) =>
      r.occurredAt >= filter.from && r.occurredAt < filter.to
      && (!filter.workspaceId || r.workspaceId === filter.workspaceId)
      && (!filter.feature || r.feature === filter.feature)
      && (!filter.model || r.model === filter.model));
    const key = (r: AiUsageRecord) =>
      filter.groupBy === AiUsageGroupBy.WORKSPACE ? r.workspaceId : filter.groupBy === AiUsageGroupBy.USER ? `${r.userId}` : `${r.workspaceId}/${r.userId}`;
    const groups = new Map<string, AiUsageRecord[]>();
    for (const r of matching) groups.set(key(r), [...(groups.get(key(r)) ?? []), r]);
    const items: AiUsageRow[] = [...groups.values()].map((rs) => ({
      ...totals(rs),
      workspace: filter.groupBy === AiUsageGroupBy.USER ? null : { id: rs[0].workspaceId, name: null },
      user: filter.groupBy === AiUsageGroupBy.WORKSPACE ? null : { id: rs[0].userId, name: null, email: null },
    }));
    const start = (filter.page - 1) * filter.limit;
    return { items: items.slice(start, start + filter.limit), total: items.length, page: filter.page, limit: filter.limit, totals: totals(matching), models: [...new Set(matching.map((r) => r.model))].sort() };
  }
}

function totals(records: AiUsageRecord[]): AiUsageTotals {
  const sum = (f: (r: AiUsageRecord) => number, rs = records) => rs.reduce((n, r) => n + f(r), 0);
  const tokens = (r: AiUsageRecord) => r.inputTokens + r.outputTokens + r.cacheReadTokens + r.cacheWriteTokens;
  const features = Object.fromEntries(Object.values(AiFeature).map((feature) => {
    const of = records.filter((r) => r.feature === feature);
    return [feature, { calls: of.length, tokens: sum(tokens, of) }];
  })) as AiUsageTotals['features'];
  // Picodollars, exact like the SQL
  const pico = records.reduce((n, r) => n + (r.cost ? BigInt(r.cost.replace('.', '')) : 0n), 0n).toString().padStart(13, '0');
  return {
    calls: records.length,
    inputTokens: sum((r) => r.inputTokens),
    outputTokens: sum((r) => r.outputTokens),
    cacheTokens: sum((r) => r.cacheReadTokens + r.cacheWriteTokens),
    cost: `${pico.slice(0, -12)}.${pico.slice(-12)}`,
    unpricedCalls: records.filter((r) => r.cost === null).length,
    features,
  };
}
