import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AiUsageRecord } from '../../../domain/entities/ai-usage-record';
import { AiUsageRecordRepository } from '../../../domain/repositories/ai-usage-record.repository';
import { AiFeature } from '../../../domain/enums/ai-feature.enum';
import {
  AiUsageFilter,
  AiUsageGroupBy,
  AiUsageReport,
  AiUsageRow,
  AiUsageSortField,
  AiUsageTotals,
} from '../../../domain/ai-usage-report';
import { containsPattern, LIKE_ESCAPE } from '../../../../shared/infrastructure/typeorm/like-pattern';
import { AiUsageRecordModel } from '../models/ai-usage-record.model';

const FEATURES = Object.values(AiFeature);

const USER_NAME = `NULLIF(TRIM(CONCAT_WS(' ', u."firstName", u."lastName")), '')`;

/** The grouping columns, and what "name" sorts by, for each way of grouping. */
const GROUPS: Record<AiUsageGroupBy, { keys: string[]; name: string[] }> = {
  [AiUsageGroupBy.WORKSPACE]: { keys: ['r."workspaceId"', 'w.name'], name: ['w.name'] },
  [AiUsageGroupBy.USER]: { keys: ['r."userId"', 'u."firstName"', 'u."lastName"', 'u.email'], name: [USER_NAME, 'u.email'] },
  [AiUsageGroupBy.WORKSPACE_USER]: {
    keys: ['r."workspaceId"', 'w.name', 'r."userId"', 'u."firstName"', 'u."lastName"', 'u.email'],
    name: ['w.name', USER_NAME, 'u.email'],
  },
};

const TOKENS = 'r."inputTokens" + r."outputTokens" + r."cacheReadTokens" + r."cacheWriteTokens"';

/** Postgres returns sums of integers as strings. */
const int = (value: unknown) => Number(value ?? 0);

@Injectable()
export class TypeOrmAiUsageRecordRepository implements AiUsageRecordRepository {
  constructor(
    @InjectRepository(AiUsageRecordModel)
    private readonly repository: Repository<AiUsageRecordModel>,
  ) {}

  async create(record: AiUsageRecord): Promise<void> {
    await this.repository.insert({
      id: record.getId(),
      workspaceId: record.workspaceId,
      userId: record.userId,
      feature: record.feature,
      provider: record.provider,
      model: record.model,
      inputTokens: record.inputTokens,
      outputTokens: record.outputTokens,
      cacheReadTokens: record.cacheReadTokens,
      cacheWriteTokens: record.cacheWriteTokens,
      cost: record.cost,
      costSource: record.costSource,
      inputPrice: record.price ? String(record.price.input) : null,
      outputPrice: record.price ? String(record.price.output) : null,
      cacheReadPrice: record.price ? String(record.price.cacheRead) : null,
      cacheWritePrice: record.price ? String(record.price.cacheWrite) : null,
      priceVersion: record.priceVersion,
      occurredAt: record.occurredAt,
    });
  }

  async summarize(filter: AiUsageFilter): Promise<AiUsageReport> {
    const params: unknown[] = [];
    const p = (value: unknown) => {
      params.push(value);
      return `$${params.length}`;
    };

    const scope = [`r."occurredAt" >= ${p(filter.from)}`, `r."occurredAt" < ${p(filter.to)}`];
    if (filter.workspaceId) scope.push(`r."workspaceId" = ${p(filter.workspaceId)}`);
    const where = [...scope];
    if (filter.feature) where.push(`r.feature = ${p(filter.feature)}`);
    if (filter.model) where.push(`r.model = ${p(filter.model)}`);
    if (filter.search) {
      const pattern = p(containsPattern(filter.search));
      const inWorkspace = `w.name ILIKE ${pattern} ${LIKE_ESCAPE}`;
      const inUser = `(${USER_NAME} ILIKE ${pattern} ${LIKE_ESCAPE} OR u.email ILIKE ${pattern} ${LIKE_ESCAPE})`;
      where.push(
        filter.groupBy === AiUsageGroupBy.WORKSPACE ? inWorkspace
          : filter.groupBy === AiUsageGroupBy.USER ? inUser
            : `(${inWorkspace} OR ${inUser})`,
      );
    }

    const from = 'FROM ai_usage_records r LEFT JOIN workspaces w ON w.id = r."workspaceId" LEFT JOIN users u ON u.id = r."userId"';
    const whereSql = `WHERE ${where.join(' AND ')}`;
    // Literals, not parameters: they are fixed values, and the count below takes no unused parameter
    const featureColumns = FEATURES.map((feature) => {
      if (!/^[a-z-]+$/.test(feature)) throw new Error(`Unexpected AI feature value: ${feature}`);
      const value = `'${feature}'`;
      return `COUNT(*) FILTER (WHERE r.feature = ${value}) AS "${feature}:calls", `
        + `COALESCE(SUM(${TOKENS}) FILTER (WHERE r.feature = ${value}), 0) AS "${feature}:tokens"`;
    }).join(', ');
    const aggregates = [
      'COUNT(*) AS calls',
      'COALESCE(SUM(r."inputTokens"), 0) AS "inputTokens"',
      'COALESCE(SUM(r."outputTokens"), 0) AS "outputTokens"',
      'COALESCE(SUM(r."cacheReadTokens" + r."cacheWriteTokens"), 0) AS "cacheTokens"',
      'COALESCE(SUM(r.cost), 0)::text AS cost',
      'COUNT(*) FILTER (WHERE r.cost IS NULL) AS "unpricedCalls"',
      featureColumns,
    ].join(', ');

    const group = GROUPS[filter.groupBy];
    const direction = filter.sortOrder === 'asc' ? 'ASC' : 'DESC';
    const sortExpressions: Record<AiUsageSortField, string[]> = {
      [AiUsageSortField.NAME]: group.name,
      [AiUsageSortField.CALLS]: ['COUNT(*)'],
      [AiUsageSortField.INPUT_TOKENS]: ['SUM(r."inputTokens")'],
      [AiUsageSortField.OUTPUT_TOKENS]: ['SUM(r."outputTokens")'],
      [AiUsageSortField.COST]: ['COALESCE(SUM(r.cost), 0)'],
    };
    // Ties keep a stable order, so a row never shows on two pages
    const orderBy = [...sortExpressions[filter.sortBy].map((e) => `${e} ${direction} NULLS LAST`), ...group.keys.map((k) => `${k} ASC NULLS LAST`)].join(', ');

    const limit = p(filter.limit);
    const offset = p((filter.page - 1) * filter.limit);
    const rows: Record<string, unknown>[] = await this.repository.query(
      `SELECT ${group.keys.join(', ')}, ${aggregates} ${from} ${whereSql} GROUP BY ${group.keys.join(', ')} ORDER BY ${orderBy} LIMIT ${limit} OFFSET ${offset}`,
      params,
    );
    // The count and totals use the same parameters, minus the last two (limit and offset)
    const shared = params.slice(0, -2);
    const [{ total }] = await this.repository.query(
      `SELECT COUNT(*) AS total FROM (SELECT 1 ${from} ${whereSql} GROUP BY ${group.keys.join(', ')}) g`,
      shared,
    );
    const [totals] = await this.repository.query(`SELECT ${aggregates} ${from} ${whereSql}`, shared);
    const scopeParams = filter.workspaceId ? [filter.from, filter.to, filter.workspaceId] : [filter.from, filter.to];
    const models: { model: string }[] = await this.repository.query(
      `SELECT DISTINCT r.model ${from} WHERE ${scope.join(' AND ')} ORDER BY r.model`,
      scopeParams,
    );

    return {
      items: rows.map((row) => this.toRow(row, filter.groupBy)),
      total: int(total),
      page: filter.page,
      limit: filter.limit,
      totals: this.toTotals(totals),
      models: models.map((m) => m.model),
    };
  }

  private toTotals(row: Record<string, unknown>): AiUsageTotals {
    return {
      calls: int(row.calls),
      inputTokens: int(row.inputTokens),
      outputTokens: int(row.outputTokens),
      cacheTokens: int(row.cacheTokens),
      cost: String(row.cost ?? '0'),
      unpricedCalls: int(row.unpricedCalls),
      features: Object.fromEntries(
        FEATURES.map((f) => [f, { calls: int(row[`${f}:calls`]), tokens: int(row[`${f}:tokens`]) }]),
      ) as AiUsageTotals['features'],
    };
  }

  private toRow(row: Record<string, unknown>, groupBy: AiUsageGroupBy): AiUsageRow {
    const byWorkspace = groupBy !== AiUsageGroupBy.USER;
    const byUser = groupBy !== AiUsageGroupBy.WORKSPACE;
    const userName = [row.firstName, row.lastName].filter(Boolean).join(' ') || null;
    return {
      ...this.toTotals(row),
      workspace: byWorkspace ? { id: String(row.workspaceId), name: (row.name as string | null) ?? null } : null,
      user: byUser ? { id: (row.userId as string | null) ?? null, name: userName, email: (row.email as string | null) ?? null } : null,
    };
  }
}
