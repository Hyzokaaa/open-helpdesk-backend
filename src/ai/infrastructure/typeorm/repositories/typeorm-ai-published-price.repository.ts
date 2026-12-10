import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PaginatedResult } from '../../../../shared/domain/paginated-result';
import { containsPattern, LIKE_ESCAPE } from '../../../../shared/infrastructure/typeorm/like-pattern';
import { AiModelPriceRates } from '../../../domain/ai-price';
import { AiPriceSnapshot } from '../../../domain/ai-price-catalog-reduce';
import {
  AiPriceListFilter,
  AiPriceListRow,
  AiPriceListSortField,
  AiPublishedPriceRepository,
} from '../../../domain/repositories/ai-published-price.repository';
import { AiPublishedPriceModel } from '../models/ai-published-price.model';

/** Any number for pg_advisory_xact_lock: instances starting together replace the list one at a time. */
const REPLACE_LOCK = 4_812_301;
const INSERT_CHUNK = 200;

const num = (value: unknown) => (value === null || value === undefined ? null : Number(value));

@Injectable()
export class TypeOrmAiPublishedPriceRepository implements AiPublishedPriceRepository {
  constructor(
    @InjectRepository(AiPublishedPriceModel)
    private readonly repository: Repository<AiPublishedPriceModel>,
  ) {}

  async find(provider: string, model: string): Promise<{ rates: AiModelPriceRates; version: string } | null> {
    const row = await this.repository.findOneBy({ provider, model });
    if (!row) return null;
    const rates: AiModelPriceRates = { input: row.input, output: row.output };
    if (row.cacheRead !== null) rates.cacheRead = row.cacheRead;
    if (row.cacheWrite !== null) rates.cacheWrite = row.cacheWrite;
    if (row.tiers?.length) rates.tiers = row.tiers;
    return { rates, version: row.listVersion };
  }

  async replaceAll(snapshot: AiPriceSnapshot): Promise<void> {
    const rows = Object.entries(snapshot.providers).flatMap(([provider, models]) =>
      Object.entries(models).map(([model, rates]) => ({
        provider,
        model,
        input: rates.input,
        output: rates.output,
        cacheRead: rates.cacheRead ?? null,
        cacheWrite: rates.cacheWrite ?? null,
        tiers: rates.tiers?.length ? rates.tiers : null,
        listVersion: snapshot.version,
      })),
    );
    await this.repository.manager.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock($1)', [REPLACE_LOCK]);
      await manager.createQueryBuilder().delete().from(AiPublishedPriceModel).execute();
      for (let i = 0; i < rows.length; i += INSERT_CHUNK) {
        await manager.createQueryBuilder().insert().into(AiPublishedPriceModel).values(rows.slice(i, i + INSERT_CHUNK)).execute();
      }
    });
  }

  async countByProvider(): Promise<Record<string, number>> {
    const rows: { provider: string; count: string }[] = await this.repository.query(
      'SELECT provider, COUNT(*) AS count FROM ai_published_prices GROUP BY provider',
    );
    return Object.fromEntries(rows.map((r) => [r.provider, Number(r.count)]));
  }

  async list(filter: AiPriceListFilter): Promise<PaginatedResult<AiPriceListRow>> {
    const params: unknown[] = [];
    const p = (value: unknown) => {
      params.push(value);
      return `$${params.length}`;
    };
    const where: string[] = [];
    if (filter.provider) where.push(`COALESCE(pp.provider, ap.provider) = ${p(filter.provider)}`);
    if (filter.search) where.push(`COALESCE(pp.model, ap.model) ILIKE ${p(containsPattern(filter.search))} ${LIKE_ESCAPE}`);
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    // Every published model, and the models only priced here
    const from = 'FROM ai_published_prices pp FULL OUTER JOIN ai_model_prices ap ON ap.provider = pp.provider AND ap.model = pp.model';
    const direction = filter.sortOrder === 'desc' ? 'DESC' : 'ASC';
    const sort: Record<AiPriceListSortField, string> = {
      [AiPriceListSortField.MODEL]: 'COALESCE(pp.model, ap.model)',
      // The price that applies: the one set here, else the published one
      [AiPriceListSortField.INPUT]: 'COALESCE(ap.input, pp.input)',
      [AiPriceListSortField.OUTPUT]: 'COALESCE(ap.output, pp.output)',
    };
    const order = `${sort[filter.sortBy]} ${direction} NULLS LAST, COALESCE(pp.provider, ap.provider), COALESCE(pp.model, ap.model)`;

    const [{ total }] = await this.repository.query(`SELECT COUNT(*) AS total ${from} ${whereSql}`, params);
    const rows: Record<string, unknown>[] = await this.repository.query(
      `SELECT COALESCE(pp.provider, ap.provider) AS provider, COALESCE(pp.model, ap.model) AS model,
              pp.input AS "pInput", pp.output AS "pOutput", pp."cacheRead" AS "pCacheRead", pp."cacheWrite" AS "pCacheWrite", pp.tiers AS "pTiers",
              ap.input AS "aInput", ap.output AS "aOutput", ap."cacheRead" AS "aCacheRead", ap."cacheWrite" AS "aCacheWrite"
       ${from} ${whereSql} ORDER BY ${order} LIMIT ${p(filter.limit)} OFFSET ${p((filter.page - 1) * filter.limit)}`,
      params,
    );

    return {
      items: rows.map((r) => {
        let published: AiModelPriceRates | null = null;
        if (r.pInput !== null) {
          published = { input: Number(r.pInput), output: Number(r.pOutput) };
          if (r.pCacheRead !== null) published.cacheRead = Number(r.pCacheRead);
          if (r.pCacheWrite !== null) published.cacheWrite = Number(r.pCacheWrite);
          if (Array.isArray(r.pTiers) && r.pTiers.length) published.tiers = r.pTiers as AiModelPriceRates['tiers'];
        }
        const own = r.aInput !== null
          ? { input: Number(r.aInput), output: Number(r.aOutput), cacheRead: num(r.aCacheRead), cacheWrite: num(r.aCacheWrite) }
          : null;
        return { provider: String(r.provider), model: String(r.model), published, own };
      }),
      total: Number(total),
      page: filter.page,
      limit: filter.limit,
    };
  }
}
