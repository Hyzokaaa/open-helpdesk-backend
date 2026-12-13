import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { TicketRepository } from '../../../ticket/domain/repositories/ticket.repository';
import { ChatCompletionResult } from '../ai.service';
import { AiFeature } from '../enums/ai-feature.enum';

export interface AuditAiUseProps {
  workspaceId: string;
  userId: string;
  /** The ticket whose text it was, as the caller says: kept only when it is one of the workspace's. */
  ticketId?: string;
  feature: AiFeature;
  /** The answer the AI gave; none when a result already made was handed out again. */
  result: ChatCompletionResult | null;
  /** The kept result it gave or reused, on a ticket. */
  resultId?: string;
  /** How much text went to the AI: its length, never the text itself. */
  characters: number;
  /** The language asked for: the one to translate to, or the one to improve in. */
  language?: string;
}

const ACTIONS: Record<AiFeature, AuditAction> = {
  [AiFeature.IMPROVE]: AuditAction.AI_TEXT_IMPROVED,
  [AiFeature.TRANSLATE]: AuditAction.AI_TEXT_TRANSLATED,
};

/**
 * Records in the audit log that someone used the AI: who, on which ticket, with which provider and
 * model, and how much it read and wrote. Neither the text nor the answer: the log is read more widely
 * than the ticket.
 */
export class AuditAiUse {
  constructor(
    private readonly createAuditLog: CreateAuditLogEntry,
    private readonly ticketRepository: TicketRepository,
  ) {}

  async execute(props: AuditAiUseProps): Promise<void> {
    const ticket = props.ticketId ? await this.ticketRepository.findById(props.ticketId) : null;
    const onTicket = ticket && ticket.workspaceId === props.workspaceId ? ticket.getId() : null;
    const usage = props.result?.usage;
    await this.createAuditLog.execute({
      action: ACTIONS[props.feature],
      category: onTicket ? AuditCategory.TICKET : AuditCategory.WORKSPACE,
      level: AuditLevel.INFO,
      source: 'ui',
      entityType: onTicket ? 'ticket' : 'workspace',
      entityId: onTicket ?? props.workspaceId,
      userId: props.userId,
      workspaceId: props.workspaceId,
      metadata: {
        ...(onTicket ? { ticketId: onTicket } : {}),
        ...(props.resultId ? { resultId: props.resultId } : {}),
        // A result handed out again: no call, no cost
        ...(props.result ? { provider: props.result.provider, model: props.result.model } : { reused: true }),
        characters: props.characters,
        ...(props.language ? { language: props.language } : {}),
        ...(usage ? { inputTokens: usage.inputTokens + usage.cacheReadTokens + usage.cacheWriteTokens, outputTokens: usage.outputTokens } : {}),
      },
    });
  }
}
