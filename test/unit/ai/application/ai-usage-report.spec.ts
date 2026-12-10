import { GetWorkspaceAiUsageQuery } from '../../../../src/ai/application/queries/get-workspace-ai-usage.query';
import { SummarizeAiUsage } from '../../../../src/ai/domain/services/ai-usage-summarize';
import { AiUsageGroupBy, AiUsageSortField, usageMonthRange } from '../../../../src/ai/domain/ai-usage-report';
import { AiUsageRecord } from '../../../../src/ai/domain/entities/ai-usage-record';
import { AiCostSource } from '../../../../src/ai/domain/ai-price';
import { AiFeature } from '../../../../src/ai/domain/enums/ai-feature.enum';
import { AiProvider } from '../../../../src/ai/domain/enums/ai-provider.enum';
import { EnsureWorkspacePermission } from '../../../../src/workspace/domain/services/workspace-ensure-permission';
import { Workspace } from '../../../../src/workspace/domain/entities/workspace';
import { WorkspaceMember } from '../../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { AccessDeniedError, DomainValidationError } from '../../../../src/shared/domain/errors';
import { MockAiUsageRecordRepository } from '../../../mocks/mock-ai-usage-record.repository';
import { MockWorkspaceRepository } from '../../../mocks/mock-workspace.repository';
import { MockWorkspaceMemberRepository } from '../../../mocks/mock-workspace-member.repository';

const record = (id: string, over: Partial<ConstructorParameters<typeof AiUsageRecord>[0]> = {}) => new AiUsageRecord({
  id, workspaceId: 'ws-1', userId: 'u-1', feature: AiFeature.IMPROVE, provider: AiProvider.ANTHROPIC, model: 'claude-haiku-5-5',
  inputTokens: 100, outputTokens: 20, cacheReadTokens: 0, cacheWriteTokens: 0, cost: '0.000020000000', costSource: AiCostSource.CATALOG,
  price: null, priceVersion: null, occurredAt: new Date(Date.UTC(2026, 11, 5)), ...over,
});

describe('usageMonthRange', () => {
  it('covers the month in UTC, end excluded', () => {
    expect(usageMonthRange('2026-12')).toEqual({ from: new Date('2026-12-01T00:00:00Z'), to: new Date('2027-01-01T00:00:00Z') });
  });

  it('refuses anything that is not a month', () => {
    for (const bad of ['2026-13', '2026-1', 'december', '']) expect(() => usageMonthRange(bad)).toThrow(DomainValidationError);
  });
});

describe('SummarizeAiUsage', () => {
  it('groups by workspace and sorts figures largest first unless told otherwise', async () => {
    const records = new MockAiUsageRecordRepository();
    await new SummarizeAiUsage(records).execute({ month: '2026-12', page: 1, limit: 20 });
    expect(records.filters[0]).toMatchObject({ groupBy: AiUsageGroupBy.WORKSPACE, sortBy: AiUsageSortField.CALLS, sortOrder: 'desc' });

    await new SummarizeAiUsage(records).execute({ month: '2026-12', sortBy: 'name', page: 1, limit: 500 });
    expect(records.filters[1]).toMatchObject({ sortBy: AiUsageSortField.NAME, sortOrder: 'asc', limit: 100 });
  });

  it('refuses an unknown grouping, feature or column', async () => {
    const summarize = new SummarizeAiUsage(new MockAiUsageRecordRepository());
    for (const bad of [{ groupBy: 'account' }, { feature: 'summarize' }, { sortBy: 'apiKey' }]) {
      await expect(summarize.execute({ month: '2026-12', page: 1, limit: 20, ...bad })).rejects.toBeInstanceOf(DomainValidationError);
    }
  });
});

describe('GetWorkspaceAiUsageQuery', () => {
  let records: MockAiUsageRecordRepository;
  let query: GetWorkspaceAiUsageQuery;

  beforeEach(() => {
    records = new MockAiUsageRecordRepository();
    const workspaces = new MockWorkspaceRepository();
    const members = new MockWorkspaceMemberRepository();
    workspaces.seed(new Workspace({ id: 'ws-1', name: 'One', slug: 'one', description: '' }));
    members.seed(new WorkspaceMember({ id: 'm-1', workspaceId: 'ws-1', userId: 'admin', role: WorkspaceRole.ADMIN }));
    members.seed(new WorkspaceMember({ id: 'm-2', workspaceId: 'ws-1', userId: 'agent', role: WorkspaceRole.USER }));
    records.records = [
      record('r1'),
      record('r2', { feature: AiFeature.TRANSLATE, userId: 'u-2', cost: null, costSource: AiCostSource.UNKNOWN }),
      record('r3', { workspaceId: 'ws-other' }),
    ];
    query = new GetWorkspaceAiUsageQuery(workspaces, new EnsureWorkspacePermission(members), new SummarizeAiUsage(records));
  });

  const ask = (over: Record<string, unknown> = {}) =>
    query.execute({ workspaceSlug: 'one', userId: 'admin', isSystemAdmin: false, month: '2026-12', page: 1, limit: 20, ...over });

  it('shows only its own calls, per person and feature, in tokens and never the cost', async () => {
    const report = await ask();

    expect(records.filters[0]).toMatchObject({ workspaceId: 'ws-1', groupBy: AiUsageGroupBy.USER });
    expect(report.totals).toEqual({
      calls: 2, inputTokens: 200, outputTokens: 40, cacheTokens: 0,
      features: { improve: { calls: 1, tokens: 120 }, translate: { calls: 1, tokens: 120 } },
    });
    expect(JSON.stringify(report)).not.toMatch(/cost|unpriced|ws-other/i);
  });

  it('never sorts by cost', async () => {
    await ask({ sortBy: 'cost' });
    expect(records.filters[0].sortBy).toBe(AiUsageSortField.CALLS);
  });

  it('is for the workspace\'s administrators', async () => {
    await expect(ask({ userId: 'agent' })).rejects.toBeInstanceOf(AccessDeniedError);
    await expect(ask({ userId: 'stranger' })).rejects.toBeInstanceOf(AccessDeniedError);
  });
});
