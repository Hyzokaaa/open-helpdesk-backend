import { SaveAiModelPriceCommand } from '../../../../src/ai/application/commands/save-ai-model-price.command';
import { DeleteAiModelPriceCommand } from '../../../../src/ai/application/commands/delete-ai-model-price.command';
import { GetAiModelPriceQuery } from '../../../../src/ai/application/queries/get-ai-model-price.query';
import { SaveAiModelPrice } from '../../../../src/ai/domain/services/ai-model-price-save';
import { FindAiModelPrice } from '../../../../src/ai/domain/services/ai-model-price-find';
import { AiProvider } from '../../../../src/ai/domain/enums/ai-provider.enum';
import { CreateAuditLogEntry } from '../../../../src/audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../../src/audit-log/domain/enums/audit-action.enum';
import { DomainValidationError } from '../../../../src/shared/domain/errors';
import { MockAiPublishedPriceRepository } from '../../../mocks/mock-ai-published-price.repository';
import { MockAiModelPriceRepository } from '../../../mocks/mock-ai-model-price.repository';
import { MockAuditLogRepository } from '../../../mocks/mock-audit-log.repository';
import { FakeIdGenerator } from '../../../mocks/fake-id-generator';

describe('AI model prices', () => {
  let prices: MockAiModelPriceRepository;
  let audit: MockAuditLogRepository;
  let save: SaveAiModelPriceCommand;
  let remove: DeleteAiModelPriceCommand;
  let get: GetAiModelPriceQuery;

  beforeEach(() => {
    prices = new MockAiModelPriceRepository();
    audit = new MockAuditLogRepository();
    const auditLog = new CreateAuditLogEntry(new FakeIdGenerator('audit'), audit);
    save = new SaveAiModelPriceCommand(new SaveAiModelPrice(new FakeIdGenerator('price'), prices), auditLog);
    remove = new DeleteAiModelPriceCommand(prices, auditLog);
    const catalog = MockAiPublishedPriceRepository.with({ version: '2026-12-05', providers: { anthropic: { 'claude-haiku-4-5': { input: 1, output: 5 } } } });
    get = new GetAiModelPriceQuery(new FindAiModelPrice(prices, catalog));
  });

  it('sets a price once per model, replacing the earlier one, and records who did it', async () => {
    await save.execute({ input: { provider: 'anthropic', model: ' claude-haiku-4-5 ', input: 0.8, output: 4 }, userId: 'admin' });
    await save.execute({ input: { provider: 'anthropic', model: 'claude-haiku-4-5', input: 0.9, output: 4.5, cacheRead: 0.09 }, userId: 'admin' });

    expect(prices.prices).toHaveLength(1);
    expect(prices.prices[0]).toMatchObject({ model: 'claude-haiku-4-5', input: 0.9, output: 4.5, cacheRead: 0.09, cacheWrite: null });
    expect(audit.entries.map((e) => e.action)).toEqual([AuditAction.SYSTEM_AI_PRICE_SET, AuditAction.SYSTEM_AI_PRICE_SET]);
  });

  it('shows the price set here next to the published one', async () => {
    await save.execute({ input: { provider: 'anthropic', model: 'claude-haiku-4-5-20251001', input: 0, output: 0 }, userId: 'admin' });

    expect(await get.execute({ provider: 'anthropic', model: 'claude-haiku-4-5-20251001' })).toEqual({
      admin: { input: 0, output: 0, cacheRead: null, cacheWrite: null },
      published: { rates: { input: 1, output: 5 }, version: '2026-12-05', model: 'claude-haiku-4-5', source: 'models.dev' },
    });
  });

  it('refuses a price that is not one', async () => {
    for (const bad of [-1, Number.NaN, Number.POSITIVE_INFINITY, 1_000_000]) {
      await expect(save.execute({ input: { provider: 'anthropic', model: 'm', input: bad, output: 1 }, userId: 'admin' }))
        .rejects.toBeInstanceOf(DomainValidationError);
    }
    await expect(save.execute({ input: { provider: 'nope', model: 'm', input: 1, output: 1 }, userId: 'admin' })).rejects.toBeInstanceOf(DomainValidationError);
    expect(prices.prices).toEqual([]);
  });

  it('removes a price and records it; removing a price never set does nothing', async () => {
    await save.execute({ input: { provider: 'openrouter', model: 'x/y', input: 1, output: 2 }, userId: 'admin' });
    await remove.execute({ provider: 'openrouter', model: 'x/y', userId: 'admin' });
    await remove.execute({ provider: 'openrouter', model: 'x/y', userId: 'admin' });

    expect(await prices.findByModel(AiProvider.OPENROUTER, 'x/y')).toBeNull();
    expect(audit.entries.map((e) => e.action)).toEqual([AuditAction.SYSTEM_AI_PRICE_SET, AuditAction.SYSTEM_AI_PRICE_REMOVED]);
  });
});
