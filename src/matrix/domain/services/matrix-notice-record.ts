import { IdGenerator } from '../../../shared/domain/id-generator';
import { AuditLogRepository } from '../../../audit-log/domain/repositories/audit-log.repository';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { User } from '../../../user/domain/entities/user';
import { auditableMatrixError } from '../matrix-error-text';

/**
 * Why a personal notice did not go out: nothing can write for the workspace, the person left or
 * rejected the bot's chat, the minute's notices were spent (they are summed up in the chat), or
 * Matrix refused or failed it.
 */
export type MatrixNoticeNotSentReason = 'no-bot' | 'chat-paused' | 'rate-limited' | 'matrix-send-failed';

export type MatrixNoticeOutcome =
  | { sent: true }
  | { sent: false; reason: Exclude<MatrixNoticeNotSentReason, 'matrix-send-failed'> }
  /** `token` is only there to be taken out of the error's text. */
  | { sent: false; reason: 'matrix-send-failed'; error: unknown; token: string };

interface Props {
  outcome: MatrixNoticeOutcome;
  /** The notice's kind: 'comment', 'status-changed', a NoticeKind's key… */
  kind: string;
  /** Whom it was for: one person per notice, or everyone it was for when nothing can write to any of them. */
  users: User[];
  /** The bot's Matrix ID; null when there is none. */
  bot: string | null;
  workspaceId: string | null;
  ticket?: { id: string; name: string; reference?: string } | null;
}

/** Left out on purpose, not a failure. */
const EXPECTED = new Set<MatrixNoticeNotSentReason>(['chat-paused', 'rate-limited']);

/**
 * One entry per personal Matrix notice and person, sent or not, as RecordEmailSend does for emails.
 * People are named by their email, which their workspace knows, not by their Matrix ID, which is
 * theirs. Never the notice's text or link. A write that fails never stops the notices.
 */
export class RecordMatrixNotice {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: AuditLogRepository,
  ) {}

  async execute(props: Props): Promise<void> {
    const { outcome, ticket } = props;
    const metadata: Record<string, unknown> = {
      kind: props.kind,
      to: props.users.map((u) => u.email),
      ...(props.bot && { bot: props.bot }),
      ...(ticket && { ticketId: ticket.id, ...(ticket.reference && { ticketReference: ticket.reference }), ticketName: ticket.name }),
    };
    if (!outcome.sent) {
      metadata.reason = outcome.reason;
      if (outcome.reason === 'matrix-send-failed') {
        const { error, errorCode } = auditableMatrixError(outcome.error, outcome.token);
        metadata.error = error;
        if (errorCode) metadata.errorCode = errorCode;
      }
    }
    await new CreateAuditLogEntry(this.idGenerator, this.repository).execute({
      action: outcome.sent ? AuditAction.MATRIX_NOTICE_SENT : AuditAction.MATRIX_NOTICE_NOT_SENT,
      // Kept apart from the ticket's own entries, so they do not fill its activity tab
      entityType: 'matrix-notice',
      entityId: ticket?.id ?? props.workspaceId ?? 'system',
      userId: null,
      workspaceId: props.workspaceId,
      metadata,
      category: AuditCategory.NOTIFICATIONS,
      level: levelOf(outcome),
      source: 'system',
    }).catch(() => undefined);
  }
}

function levelOf(outcome: MatrixNoticeOutcome): AuditLevel {
  if (outcome.sent || EXPECTED.has(outcome.reason)) return AuditLevel.INFO;
  // Nothing can write there: a setting to fix, like no mail server at all
  return outcome.reason === 'no-bot' ? AuditLevel.WARNING : AuditLevel.ERROR;
}
