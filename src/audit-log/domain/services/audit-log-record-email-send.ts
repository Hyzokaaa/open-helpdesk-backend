import { IdGenerator } from '../../../shared/domain/id-generator';
import { AuditAction } from '../enums/audit-action.enum';
import { AuditCategory } from '../enums/audit-category.enum';
import { AuditLevel } from '../enums/audit-level.enum';
import { AuditLogRepository } from '../repositories/audit-log.repository';
import { CreateAuditLogEntry } from './audit-log-create';

/** The outcome of a send, as the email services report it (`SendEmailResult`) */
interface SendOutcome {
  success: boolean;
  mock?: boolean;
  error?: string;
  errorCode?: string;
  response?: string;
  messageId?: string;
  rejected?: string[];
  via?: 'mailbox' | 'workspace' | 'global';
  /** The mailbox whose server it went out through: as itself (via 'mailbox'), or as the workspace sender linked to it (via 'workspace'). */
  mailboxId?: string;
  /** Not sent on purpose: the person must not be emailed (see EmailOptOuts). */
  optedOut?: boolean;
  /** Not sent on purpose because the ticket mutes this kind of customer email: which kind and who muted it. */
  muted?: { notice: string | null; setBy: unknown };
  /** Recipients left out because their domain cannot receive email; with nobody left, nothing was sent. */
  undeliverable?: string[];
  /** Not sent because the ticket's mailbox cannot send: why ('mailbox-sending-incomplete', 'no-workspace-sender'). */
  cannotSend?: string;
}

interface RecordEmailSendProps {
  result: SendOutcome;
  /** What the email is: `invitation`, `ticket-notification`, `password-reset`… */
  type: string;
  to: string | string[];
  subject: string;
  workspaceId: string | null;
  ticketId?: string | null;
  /** How people know the ticket: its title and, when the caller has it, its reference (TK-000042) */
  ticketName?: string | null;
  ticketReference?: string | null;
  /** The record the email is about, when it is not a ticket (an invitation, a survey, an account) */
  entityType?: string;
  entityId?: string;
  /** Who caused the email, when someone did (an inviter); automatic emails have none */
  userId?: string | null;
  source?: string;
}

/**
 * One entry per email, sent or not, with what is needed to tell why a person did not get it:
 * recipient, subject, type, ticket, the server used and the server's answer.
 *
 * A send that was only simulated for lack of a mail server is recorded as not sent. Links, tokens
 * and passwords never reach this entry: only the subject, never the body.
 */
export class RecordEmailSend {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: AuditLogRepository,
  ) {}

  async execute(props: RecordEmailSendProps): Promise<void> {
    const { result } = props;
    const sent = result.success && !result.mock;
    const metadata: Record<string, unknown> = {
      type: props.type,
      to: Array.isArray(props.to) ? props.to : [props.to],
      subject: props.subject,
      ...(props.ticketId && { ticketId: props.ticketId }),
      ...(props.ticketReference && { ticketReference: props.ticketReference }),
      ...(props.ticketName && { ticketName: props.ticketName }),
      ...(result.via && !result.mock && { via: result.via }),
      ...(result.mailboxId && { mailboxId: result.mailboxId }),
    };
    // Whom it was not sent to because their domain cannot receive email, whether the others got it or not
    const undeliverable = result.undeliverable?.length ? result.undeliverable : null;
    if (undeliverable) metadata.undeliverable = undeliverable;
    // Left out on purpose, not a failure: nobody could receive it
    const skipped = !sent && !!undeliverable && !result.mock && !result.error;
    if (sent) {
      // The server's own words with its queue id, so the email can be followed in its logs
      if (result.response) metadata.response = result.response;
      if (result.messageId) metadata.messageId = result.messageId;
      if (result.rejected?.length) metadata.rejected = result.rejected;
    } else {
      metadata.reason = result.cannotSend ? result.cannotSend : result.muted ? 'customer-notice-muted' : result.optedOut ? 'recipient-opted-out' : skipped ? 'recipient-domain-cannot-receive' : result.mock ? 'no-email-service' : 'send-failed';
      if (result.muted) {
        metadata.notice = result.muted.notice;
        metadata.setBy = result.muted.setBy ?? null;
      }
      if (result.error) metadata.error = result.error;
      if (result.errorCode) metadata.errorCode = result.errorCode;
    }

    // An audit write that fails must not turn into a failed send for the caller
    await new CreateAuditLogEntry(this.idGenerator, this.repository).execute({
      action: sent ? AuditAction.EMAIL_SENT : AuditAction.EMAIL_SEND_FAILED,
      // Kept apart from the ticket's own entries, so they do not fill its activity tab
      entityType: props.entityType ?? 'email',
      entityId: props.entityId ?? props.ticketId ?? props.workspaceId ?? 'system',
      userId: props.userId ?? null,
      workspaceId: props.workspaceId,
      metadata,
      category: AuditCategory.EMAIL,
      // A mailbox that cannot send is a setting to fix, like no mail server at all
      level: sent || result.optedOut || skipped ? AuditLevel.INFO : result.mock || result.cannotSend ? AuditLevel.WARNING : AuditLevel.ERROR,
      source: props.source ?? 'system',
    }).catch(() => undefined);
  }
}
