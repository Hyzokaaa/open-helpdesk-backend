import { AiPriceListError, pricedModelsPerProvider, reduceAiPriceList } from '../../../../src/ai/domain/ai-price-catalog-reduce';
import { AiPriceListSource, RefreshAiPriceCatalog } from '../../../../src/ai/domain/services/ai-price-catalog-refresh';
import { LoadReleaseAiPrices } from '../../../../src/ai/domain/services/ai-price-catalog-release-load';
import { UpdateAiPriceCatalogSettings } from '../../../../src/ai/domain/services/ai-price-catalog-settings-update';
import { AiPriceListOrigin } from '../../../../src/ai/domain/entities/ai-price-catalog-settings';
import { RefreshAiPricesCommand } from '../../../../src/ai/application/commands/refresh-ai-prices.command';
import { GetAiPriceCatalogQuery } from '../../../../src/ai/application/queries/get-ai-price-catalog.query';
import { ListAiPricesQuery } from '../../../../src/ai/application/queries/list-ai-prices.query';
import { RELEASE_AI_PRICES } from '../../../../src/ai/infrastructure/prices/release-ai-prices';
import { CreateAuditLogEntry } from '../../../../src/audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../../src/audit-log/domain/enums/audit-action.enum';
import { DomainValidationError } from '../../../../src/shared/domain/errors';
import { MockAiPriceCatalogSettingsRepository } from '../../../mocks/mock-ai-price-catalog-settings.repository';
import { MockAiPublishedPriceRepository } from '../../../mocks/mock-ai-published-price.repository';
import { MockAuditLogRepository } from '../../../mocks/mock-audit-log.repository';
import { FakeIdGenerator } from '../../../mocks/fake-id-generator';

const PROVIDERS = ['anthropic', 'openai', 'google', 'groq', 'mistral', 'openrouter'];

/** A list in models.dev's shape, with `n` priced models per provider (plus a free one). */
function publishedList(n = 2) {
  const list: Record<string, unknown> = {};
  for (const p of PROVIDERS) {
    const models: Record<string, unknown> = { free: { cost: { input: 0, output: 0 } }, unpriced: { name: 'x' }, broken: { cost: { input: -1, output: 2 } } };
    for (let i = 0; i < n; i++) models[`${p}-m${i}`] = { cost: { input: 1, output: 5, cache_read: 0.1 } };
    list[p] = { id: p, models };
  }
  return list;
}

const release = reduceAiPriceList(publishedList(10), '2026-12-01');

describe('reduceAiPriceList', () => {
  it('keeps our providers under our ids, priced models only, with tiers', () => {
    const list = publishedList(1);
    (list.anthropic as any).models['claude-haiku-5-5'] = { cost: { input: 0.1, output: 0.5, tiers: [{ input: 0.5, output: 2.5, tier: { type: 'context', size: 100000 } }] } };
    const snapshot = reduceAiPriceList(list, '2026-12-05');

    expect(Object.keys(snapshot.providers).sort()).toEqual(['anthropic', 'gemini', 'groq', 'mistral', 'openai', 'openrouter']);
    expect(snapshot.providers.anthropic['claude-haiku-5-5']).toEqual({ input: 0.1, output: 0.5, tiers: [{ abovePromptTokens: 100000, input: 0.5, output: 2.5 }] });
    expect(snapshot.providers.openai.free).toEqual({ input: 0, output: 0 });
    expect(snapshot.providers.openai).not.toHaveProperty('unpriced');
    expect(snapshot.providers.openai).not.toHaveProperty('broken');
  });

  it('refuses a list that lost a provider or most of its models', () => {
    const missing = publishedList(10);
    delete missing.groq;
    expect(() => reduceAiPriceList(missing, 'v', pricedModelsPerProvider(release))).toThrow(AiPriceListError);
    expect(() => reduceAiPriceList(publishedList(2), 'v', pricedModelsPerProvider(release))).toThrow(/went from 11 priced models to 3/);
    expect(() => reduceAiPriceList('<html>', 'v')).toThrow(AiPriceListError);
  });

  it('ships a valid list with this version, saying where it comes from', () => {
    expect(RELEASE_AI_PRICES).toMatchObject({ source: 'models.dev', url: 'https://models.dev/api.json', licence: expect.stringContaining('MIT') });
    expect(RELEASE_AI_PRICES.version).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Object.values(pricedModelsPerProvider(RELEASE_AI_PRICES)).every((n) => n > 0)).toBe(true);
  });
});

describe('the prices in use', () => {
  let settings: MockAiPriceCatalogSettingsRepository;
  let prices: MockAiPublishedPriceRepository;
  let list: unknown;
  const source: AiPriceListSource = { fetch: async () => { if (list instanceof Error) throw list; return list; } };
  const now = new Date('2026-12-06T04:30:00Z');
  const refresh = () => new RefreshAiPriceCatalog(settings, prices, source);

  beforeEach(async () => {
    settings = new MockAiPriceCatalogSettingsRepository();
    prices = new MockAiPublishedPriceRepository();
    list = publishedList(12);
  });

  it('start with the release\'s list on a new installation', async () => {
    expect(await new LoadReleaseAiPrices(settings, prices).execute(release)).toEqual({ loaded: true });
    expect(prices.snapshot).toBe(release);
    expect(settings.settings).toMatchObject({ listVersion: '2026-12-01', origin: AiPriceListOrigin.RELEASE, autoRefresh: false });

    expect(await new LoadReleaseAiPrices(settings, prices).execute(release)).toEqual({ loaded: false });
    expect(prices.replaced).toBe(1);
  });

  it('are not downloaded while the daily download is off, the default', async () => {
    await new LoadReleaseAiPrices(settings, prices).execute(release);
    expect(await refresh().execute({ now })).toEqual({ status: 'off' });
    expect(prices.snapshot).toBe(release);
  });

  it('are replaced by a download, and an older release does not take them back', async () => {
    await new LoadReleaseAiPrices(settings, prices).execute(release);
    await new UpdateAiPriceCatalogSettings(settings).execute({ autoRefresh: true });

    expect(await refresh().execute({ now })).toEqual({ status: 'refreshed', version: '2026-12-06', models: 78 });
    expect(settings.settings).toMatchObject({ listVersion: '2026-12-06', origin: AiPriceListOrigin.DOWNLOADED, fetchedAt: now, lastError: null });

    expect(await new LoadReleaseAiPrices(settings, prices).execute(release)).toEqual({ loaded: false });
    expect(prices.snapshot.version).toBe('2026-12-06');
    expect((await new LoadReleaseAiPrices(settings, prices).execute({ ...release, version: '2027-01-10' })).loaded).toBe(true);
  });

  it('stay as they were when a download fails or looks broken, which is recorded', async () => {
    await new LoadReleaseAiPrices(settings, prices).execute(release);
    await new UpdateAiPriceCatalogSettings(settings).execute({ autoRefresh: true });

    list = new Error('timeout');
    expect(await refresh().execute({ now })).toEqual({ status: 'failed', error: 'timeout' });
    list = publishedList(2);
    expect((await refresh().execute({ now })).status).toBe('failed');

    expect(prices.snapshot).toBe(release);
    expect(settings.settings).toMatchObject({ listVersion: '2026-12-01', origin: AiPriceListOrigin.RELEASE, lastAttemptAt: now });
    expect(settings.settings!.lastError).toMatch(/went from 11 priced models to 3/);
  });

  it('record a download asked by hand, even while off, and only the daily run\'s failures', async () => {
    const audit = new MockAuditLogRepository();
    const command = new RefreshAiPricesCommand(refresh(), new CreateAuditLogEntry(new FakeIdGenerator(), audit));

    expect((await command.execute({ userId: 'admin' })).status).toBe('refreshed');
    await new UpdateAiPriceCatalogSettings(settings).execute({ autoRefresh: true });
    await command.execute({ userId: null });
    list = new Error('down');
    await command.execute({ userId: null });

    expect(audit.entries.map((e) => [e.action, e.userId, (e.metadata as any).status])).toEqual([
      [AuditAction.SYSTEM_AI_PRICES_REFRESHED, 'admin', 'refreshed'],
      [AuditAction.SYSTEM_AI_PRICES_REFRESHED, null, 'failed'],
    ]);
  });

  it('say where they come from and which list is in use', async () => {
    await new LoadReleaseAiPrices(settings, prices).execute(release);
    const status = await new GetAiPriceCatalogQuery(settings, '2026-12-01').execute();

    expect(status).toMatchObject({
      source: { name: 'models.dev', site: 'https://models.dev', licence: expect.stringContaining('MIT') },
      autoRefresh: false, listVersion: '2026-12-01', origin: AiPriceListOrigin.RELEASE, releaseVersion: '2026-12-01',
    });
  });

  it('can be browsed by provider and model', async () => {
    await new LoadReleaseAiPrices(settings, prices).execute(release);
    const page = await new ListAiPricesQuery(prices).execute({ provider: 'anthropic', search: 'm1', page: 1, limit: 20 });

    expect(page.items.map((r) => r.model)).toEqual(['anthropic-m1']);
    await expect(new ListAiPricesQuery(prices).execute({ provider: 'nope', page: 1, limit: 20 })).rejects.toBeInstanceOf(DomainValidationError);
  });
});
