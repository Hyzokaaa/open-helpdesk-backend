import { directAgentIds , agentAssignees } from '../../../../src/ticket/domain/ticket-assignees';
import { AccessDeniedError, DomainValidationError, EntityNotFoundError } from '../../../../src/shared/domain/errors';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { Workspace } from '../../../../src/workspace/domain/entities/workspace';
import { TicketStatus } from '../../../../src/ticket/domain/enums/ticket-status.enum';
import { TicketAiResultKind } from '../../../../src/ticket/domain/enums/ticket-ai-result-kind.enum';
import { TicketAiResult } from '../../../../src/ticket/domain/entities/ticket-ai-result';
import { TicketParticipant } from '../../../../src/ticket/domain/entities/ticket-participant';
import { ParticipantRole } from '../../../../src/ticket/domain/enums/participant-role.enum';
import { aiSourceHash } from '../../../../src/ticket/domain/ticket-ai-source';
import { FindReusableTicketAiResult } from '../../../../src/ticket/domain/services/ticket-ai-result-find-reusable';
import { KeepTicketAiResult } from '../../../../src/ticket/domain/services/ticket-ai-result-keep';
import { ShareTicketAiResult } from '../../../../src/ticket/domain/services/ticket-ai-result-share';
import { RemoveTicketAiResult } from '../../../../src/ticket/domain/services/ticket-ai-result-remove';
import { UpdateTicket } from '../../../../src/ticket/domain/services/ticket-update';
import { ListTicketAiResultsQuery } from '../../../../src/ticket/application/queries/list-ticket-ai-results.query';
import { ManageTicketAiResultCommand } from '../../../../src/ticket/application/commands/manage-ticket-ai-result.command';
import { GetTicketQuery } from '../../../../src/ticket/application/queries/get-ticket.query';
import { RequestTicketAiResultCommand } from '../../../../src/ai/application/commands/request-ticket-ai-result.command';
import { ImproveText } from '../../../../src/ai/domain/services/improve-text';
import { TranslateText } from '../../../../src/ai/domain/services/translate-text';
import { AIService, ChatCompletionOptions, ChatCompletionResult } from '../../../../src/ai/domain/ai.service';
import { AiProvider } from '../../../../src/ai/domain/enums/ai-provider.enum';
import { AuditAiUse } from '../../../../src/ai/domain/services/ai-use-audit';
import { CreateAiUsageRecord } from '../../../../src/ai/domain/services/ai-usage-record-create';
import { ResolveAiUsageCost } from '../../../../src/ai/domain/services/ai-usage-cost-resolve';
import { FindAiModelPrice } from '../../../../src/ai/domain/services/ai-model-price-find';
import { MockAiUsageRecordRepository } from '../../../mocks/mock-ai-usage-record.repository';
import { MockAiModelPriceRepository } from '../../../mocks/mock-ai-model-price.repository';
import { MockAiPublishedPriceRepository } from '../../../mocks/mock-ai-published-price.repository';
import { RELEASE_AI_PRICES } from '../../../../src/ai/infrastructure/prices/release-ai-prices';
import { MockTicketAiResultRepository } from '../../../mocks/mock-ticket-ai-result.repository';
import { MockWorkspaceRepository } from '../../../mocks/mock-workspace.repository';
import { FakeIdGenerator } from '../../../mocks/fake-id-generator';
import { TicketWorld, WS_A, makeTicket } from './ticket-security-fixtures';

class FakeAI implements AIService {
  prompts: string[] = [];
  async complete(options: ChatCompletionOptions): Promise<ChatCompletionResult> {
    this.prompts.push(String(options.messages[0].content));
    return { content: `answer ${this.prompts.length}`, provider: AiProvider.ANTHROPIC, model: 'claude-haiku-5-5', usage: { inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0, reportedCostUsd: null } };
  }
}

const HASH = aiSourceHash('original');
const result = (id: string, userId: string | null, extra: Partial<{ shared: boolean; sourceHash: string; kind: TicketAiResultKind; language: string | null }> = {}) =>
  new TicketAiResult({ id, workspaceId: WS_A, ticketId: 'ticket-a', userId, kind: extra.kind ?? TicketAiResultKind.IMPROVE, language: extra.language ?? null, sourceHash: extra.sourceHash ?? HASH, result: `text of ${id}`, shared: extra.shared ?? false });

describe('AI results of a ticket', () => {
  let w: TicketWorld;
  let results: MockTicketAiResultRepository;
  let ai: FakeAI;
  let counted: number;
  let records: MockAiUsageRecordRepository;

  beforeEach(async () => {
    w = new TicketWorld();
    results = new MockTicketAiResultRepository();
    ai = new FakeAI();
    counted = 0;
    records = new MockAiUsageRecordRepository();
    await w.tickets.create(makeTicket({ id: 'ticket-a', reporterId: 'reporter-a', status: TicketStatus.OPEN }));
    w.member('agent-a', WorkspaceRole.AGENT);
    w.member('supervisor-a', WorkspaceRole.SUPERVISOR);
    w.member('reporter-a', WorkspaceRole.USER);
  });

  const list = (userId: string) => new ListTicketAiResultsQuery(w.ensureTicketAccess(), w.tickets, results)
    .execute({ ticketId: 'ticket-a', workspaceId: WS_A, userId, isSystemAdmin: false });

  const manage = (userId: string, resultId: string, change: { shared: boolean } | 'remove') =>
    new ManageTicketAiResultCommand(w.ensureTicketAccess(), w.ensurePermission(), new ShareTicketAiResult(results), new RemoveTicketAiResult(results), w.auditLog())
      .execute({ ticketId: 'ticket-a', workspaceId: WS_A, userId, isSystemAdmin: false, resultId, change });

  function request(userId: string, kind: TicketAiResultKind, language?: string) {
    const workspaces = new MockWorkspaceRepository();
    workspaces.seed(new Workspace({ id: WS_A, name: 'A', slug: 'a', description: '' }));
    const usage = { increment: async () => ++counted, getCount: async () => counted };
    const recordUsage = new CreateAiUsageRecord(new FakeIdGenerator(), records, new ResolveAiUsageCost(new FindAiModelPrice(new MockAiModelPriceRepository(), MockAiPublishedPriceRepository.with(RELEASE_AI_PRICES))));
    return new RequestTicketAiResultCommand(
      new ImproveText(ai), new TranslateText(ai), w.ensurePermission(), w.ensureTicketAccess(), workspaces, w.tickets,
      new FindReusableTicketAiResult(results), new KeepTicketAiResult(new FakeIdGenerator('r'), results), usage, recordUsage,
      new AuditAiUse(w.auditLog(), w.tickets),
    ).execute({ workspaceSlug: 'a', ticketId: 'ticket-a', userId, isSystemAdmin: false, kind, language });
  }

  describe('asking for one', () => {
    it('keeps a new result for the asker alone, and counts the call', async () => {
      const made = await request('agent-a', TicketAiResultKind.IMPROVE);
      expect(made).toMatchObject({ kind: 'improve', language: null, result: 'answer 1', shared: false, mine: true, reused: false });
      await new Promise((resolve) => setImmediate(resolve));
      expect(counted).toBe(1);
      expect(records.records).toHaveLength(1);
      expect(await list('supervisor-a')).toEqual([]);
    });

    it('hands the same result out again without calling the AI or counting', async () => {
      await request('agent-a', TicketAiResultKind.IMPROVE);
      const again = await request('agent-a', TicketAiResultKind.IMPROVE);
      expect(again).toMatchObject({ result: 'answer 1', reused: true });
      expect(ai.prompts).toHaveLength(1);
      await new Promise((resolve) => setImmediate(resolve));
      expect(counted).toBe(1);
      expect(records.records).toHaveLength(1);
      const audits = w.audit.entries.filter((e) => e.action === 'ai-text-improved');
      expect(audits.map((e) => e.metadata?.reused ?? false)).toEqual([false, true]);
    });

    it('gives another agent the shared result instead of paying for it again', async () => {
      const mine = await request('agent-a', TicketAiResultKind.TRANSLATE, 'es');
      await manage('agent-a', mine.id, { shared: true });
      expect(await request('supervisor-a', TicketAiResultKind.TRANSLATE, 'es')).toMatchObject({ id: mine.id, mine: false, shared: true, reused: true });
      expect(ai.prompts).toHaveLength(1);
    });

    it('tells the model the language by name and keeps its code', async () => {
      const made = await request('agent-a', TicketAiResultKind.TRANSLATE, 'pt-BR');
      expect(made.language).toBe('pt-BR');
      expect(ai.prompts[0]).toContain('to Brazilian Portuguese');
    });

    it('refuses a translation without a real language code', async () => {
      await expect(request('agent-a', TicketAiResultKind.TRANSLATE)).rejects.toThrow(DomainValidationError);
      await expect(request('agent-a', TicketAiResultKind.TRANSLATE, 'xx')).rejects.toThrow(DomainValidationError);
      expect(ai.prompts).toEqual([]);
    });

    it('is for agents only: the customer cannot, nor a read-only follower', async () => {
      await expect(request('reporter-a', TicketAiResultKind.IMPROVE)).rejects.toThrow(AccessDeniedError);
      w.member('follower-a', WorkspaceRole.AGENT);
      const ticket = (await w.tickets.findById('ticket-a'))!;
      ticket.status = TicketStatus.IN_PROGRESS;
      ticket.assignees = agentAssignees('agent-a');
      await w.tickets.update(ticket);
      w.participants.seed(new TicketParticipant({ id: 'p', ticketId: 'ticket-a', userId: 'follower-a', role: ParticipantRole.FOLLOWER }));
      await expect(request('follower-a', TicketAiResultKind.IMPROVE)).rejects.toThrow(AccessDeniedError);
      expect(ai.prompts).toEqual([]);
    });

    it('refuses someone of another workspace, and spends nothing', async () => {
      w.member('outsider', WorkspaceRole.ADMIN, 'ws-b');
      await expect(request('outsider', TicketAiResultKind.IMPROVE)).rejects.toThrow(AccessDeniedError);
      expect(ai.prompts).toEqual([]);
      expect(counted).toBe(0);
    });

    it('records what the call cost, per workspace, person, feature and model', async () => {
      await request('agent-a', TicketAiResultKind.TRANSLATE, 'es');
      expect(records.records.map((r) => [r.workspaceId, r.userId, r.feature, r.model, r.inputTokens, r.outputTokens])).toEqual([
        [WS_A, 'agent-a', 'translate', 'claude-haiku-5-5', 10, 5],
      ]);
    });

    it('still answers when the cost record cannot be saved', async () => {
      records.failWith = new Error('database down');
      await expect(request('agent-a', TicketAiResultKind.IMPROVE)).resolves.toMatchObject({ result: 'answer 1' });
    });

    it('replaces the asker\'s earlier result for the same thing', async () => {
      await results.create(result('old', 'agent-a', { sourceHash: 'an older text' }));
      await request('agent-a', TicketAiResultKind.IMPROVE);
      expect(results.results.map((r) => r.getId())).toEqual(['r-1']);
    });
  });

  describe('seeing them', () => {
    it('shows each agent their own and the shared ones, of the description as it is now', async () => {
      await results.create(result('own', 'agent-a'));
      await results.create(result('theirs', 'supervisor-a'));
      await results.create(result('shared', 'supervisor-a', { shared: true }));
      await results.create(result('stale', 'agent-a', { sourceHash: 'an older text', shared: true }));
      expect((await list('agent-a')).map((r) => [r.id, r.mine])).toEqual([['shared', false], ['own', true]]);
    });

    it('shows the customer nothing, not even shared ones', async () => {
      await results.create(result('shared', 'agent-a', { shared: true }));
      expect(await list('reporter-a')).toEqual([]);
    });

    it('keeps them out of the ticket itself, for agents too: they come only from their own endpoint', async () => {
      await results.create(result('es', null, { shared: true, kind: TicketAiResultKind.TRANSLATE, language: 'es' }));
      const ticket = await new GetTicketQuery(w.tickets, w.ensureTicketAccess())
        .execute({ ticketId: 'ticket-a', workspaceId: WS_A, userId: 'agent-a', isSystemAdmin: false });
      expect(ticket).not.toHaveProperty('aiCache');
    });
  });

  describe('sharing and removing', () => {
    it('only the owner shares or unshares, and it is in the audit log without the text', async () => {
      await results.create(result('own', 'agent-a'));
      await expect(manage('supervisor-a', 'own', { shared: true })).rejects.toThrow(AccessDeniedError);
      expect(await manage('agent-a', 'own', { shared: true })).toMatchObject({ shared: true, mine: true });
      await manage('agent-a', 'own', { shared: false });
      expect(w.audit.entries.map((e) => [e.action, e.metadata])).toEqual([
        ['ai-result-shared', { ticketId: 'ticket-a', resultId: 'own', kind: 'improve' }],
        ['ai-result-unshared', { ticketId: 'ticket-a', resultId: 'own', kind: 'improve' }],
      ]);
    });

    it('someone else\'s private result does not exist for another agent', async () => {
      await results.create(result('theirs', 'supervisor-a'));
      await expect(manage('agent-a', 'theirs', 'remove')).rejects.toThrow(EntityNotFoundError);
    });

    it('a shared result is removed by its owner or by whoever may edit the description', async () => {
      await results.create(result('legacy', null, { shared: true }));
      await expect(manage('reporter-a', 'legacy', 'remove')).rejects.toThrow(AccessDeniedError);
      await expect(manage('supervisor-a', 'legacy', 'remove')).resolves.toEqual({ removed: true });
      expect(results.results).toEqual([]);
      expect(w.audit.entries.at(-1)?.action).toBe('ai-result-removed');
    });
  });

  it('editing the description drops the results of the old text', async () => {
    await results.create(result('own', 'agent-a', { shared: true }));
    await new UpdateTicket(w.tickets, undefined, results).execute({ ticketId: 'ticket-a', description: 'new wording' });
    expect(results.results).toEqual([]);
  });
});
