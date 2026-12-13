import { Command } from '../../../shared/domain/command';
import { AccessDeniedError, DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { WorkspaceRepository } from '../../../workspace/domain/repositories/workspace.repository';
import { PERMISSIONS } from '../../../workspace/domain/permissions';
import { TicketRepository } from '../../../ticket/domain/repositories/ticket.repository';
import { EnsureTicketAccess } from '../../../ticket/domain/services/ticket-ensure-access';
import { TicketAiResultKind } from '../../../ticket/domain/enums/ticket-ai-result-kind.enum';
import { FindReusableTicketAiResult } from '../../../ticket/domain/services/ticket-ai-result-find-reusable';
import { KeepTicketAiResult } from '../../../ticket/domain/services/ticket-ai-result-keep';
import { aiSourceHash } from '../../../ticket/domain/ticket-ai-source';
import { TicketAiResultView, ticketAiResultView } from '../../../ticket/application/queries/list-ticket-ai-results.query';
import { ChatCompletionResult } from '../../domain/ai.service';
import { ImproveText } from '../../domain/services/improve-text';
import { TranslateText } from '../../domain/services/translate-text';
import { AiUsageRepository } from '../../domain/repositories/ai-usage.repository';
import { currentUsageMonth } from '../../domain/usage-month';
import { CreateAiUsageRecord } from '../../domain/services/ai-usage-record-create';
import { AuditAiUse } from '../../domain/services/ai-use-audit';
import { AiFeature } from '../../domain/enums/ai-feature.enum';
import { AI_TEXT_MAX_LENGTH } from '../../domain/ai-request-limits';
import { languageName } from '../../domain/language-name';

interface Props {
  workspaceSlug: string;
  ticketId: string;
  userId: string;
  isSystemAdmin: boolean;
  kind: TicketAiResultKind;
  /** The language code to translate to; only for a translation. */
  language?: string;
}

export interface RequestTicketAiResultResponse extends TicketAiResultView {
  /** True when it was made before, for this text, and handed out again without asking the AI. */
  reused: boolean;
}

const FEATURES: Record<TicketAiResultKind, AiFeature> = {
  [TicketAiResultKind.IMPROVE]: AiFeature.IMPROVE,
  [TicketAiResultKind.TRANSLATE]: AiFeature.TRANSLATE,
};

/**
 * Improves or translates a ticket's description for the agent who asks. The text is the ticket's as
 * it is now, read here and never taken from the request. A result already made of the same text is
 * handed out again, which neither calls the AI nor counts; a new one is kept for the asker alone.
 */
export class RequestTicketAiResultCommand implements Command<Props, RequestTicketAiResultResponse> {
  constructor(
    private readonly improveText: ImproveText,
    private readonly translateText: TranslateText,
    private readonly ensurePermission: EnsureWorkspacePermission,
    private readonly ensureTicketAccess: EnsureTicketAccess,
    private readonly workspaceRepository: WorkspaceRepository,
    private readonly ticketRepository: TicketRepository,
    private readonly findReusable: FindReusableTicketAiResult,
    private readonly keepResult: KeepTicketAiResult,
    private readonly aiUsageRepository: AiUsageRepository,
    private readonly createUsageRecord: CreateAiUsageRecord,
    private readonly auditAiUse: AuditAiUse,
  ) {}

  async execute(props: Props): Promise<RequestTicketAiResultResponse> {
    // The workspace pays for the call (quota, and in SaaS the plan limit), so the caller must belong to it
    const workspace = await this.workspaceRepository.findBySlug(props.workspaceSlug);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');
    const workspaceId = workspace.getId();
    await this.ensurePermission.execute({ workspaceId, userId: props.userId, permission: PERMISSIONS.COMMENT_CREATE, isSystemAdmin: props.isSystemAdmin });
    const viewer = await this.ensureTicketAccess.viewer({ ticketId: props.ticketId, workspaceId, userId: props.userId, isSystemAdmin: props.isSystemAdmin });
    if (!viewer.isTeam || viewer.level !== 'full') throw new AccessDeniedError('Only the agents who handle the ticket can use the AI on it');

    const ticket = await this.ticketRepository.findById(props.ticketId);
    if (!ticket) throw new EntityNotFoundError('Ticket not found');
    const text = ticket.description;
    if (!text.trim()) throw new DomainValidationError('The ticket has no description');
    if (text.length > AI_TEXT_MAX_LENGTH) throw new DomainValidationError(`The description is longer than ${AI_TEXT_MAX_LENGTH} characters`);

    const language = props.kind === TicketAiResultKind.TRANSLATE ? (props.language ?? '') : null;
    const languageForModel = language === null ? null : languageName(language);
    if (language !== null && !languageForModel) throw new DomainValidationError('A translation needs a language code, like "es" or "en"');

    const feature = FEATURES[props.kind];
    const sourceHash = aiSourceHash(text);
    const audit = (result: ChatCompletionResult | null, resultId: string) => this.auditAiUse
      .execute({ workspaceId, userId: props.userId, ticketId: props.ticketId, feature, result, resultId, characters: text.length, ...(language ? { language } : {}) })
      .catch(() => {});

    const reusable = await this.findReusable.execute({ ticketId: props.ticketId, userId: props.userId, kind: props.kind, language, sourceHash });
    if (reusable) {
      await audit(null, reusable.getId());
      return { ...ticketAiResultView(reusable, props.userId), reused: true };
    }

    const answer = languageForModel
      ? await this.translateText.execute({ text, targetLanguage: languageForModel })
      : await this.improveText.execute({ text });
    // Usage stays keyed by slug: the SaaS plan-limit guard reads it that way
    this.aiUsageRepository.increment(workspace.slug, currentUsageMonth()).catch(() => {});
    // What it spent, per workspace and person; losing a record must not lose the answer
    await this.createUsageRecord.execute({ workspaceId, userId: props.userId, feature, result: answer }).catch(() => {});

    const kept = await this.keepResult.execute({
      workspaceId, ticketId: props.ticketId, userId: props.userId, kind: props.kind, language, sourceHash, result: answer.content,
    });
    await audit(answer, kept.getId());
    return { ...ticketAiResultView(kept, props.userId), reused: false };
  }
}
