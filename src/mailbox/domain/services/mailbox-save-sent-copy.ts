import { Mailbox } from '../entities/mailbox';
import { MailboxRepository } from '../repositories/mailbox.repository';
import { SentCopyResult, SentCopyStore } from '../sent-copy-store';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';

export interface SaveSentCopyProps {
  mailbox: Mailbox;
  /** The message exactly as it went out. */
  raw: Buffer;
  messageId: string;
  sentAt: Date;
  /** For the audit entry of a failure: who it was sent to and its subject, never the body. */
  to: string | string[];
  subject: string;
}

/**
 * Saves the copy of an email the mailbox already sent in its Sent folder. It never throws: the
 * email is sent whatever happens here, and is neither sent again nor marked failed. A failure is
 * recorded on the mailbox (so its settings say so) and in the audit log, and cleared by the next
 * copy that is saved.
 */
export class SaveSentCopy {
  constructor(
    private readonly store: SentCopyStore,
    private readonly repository: MailboxRepository,
    private readonly auditLog: CreateAuditLogEntry,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(props: SaveSentCopyProps): Promise<SentCopyResult | null> {
    const { mailbox } = props;
    let result: SentCopyResult;
    try {
      result = await this.store.save(mailbox, props.raw, props.messageId, props.sentAt);
    } catch (err) {
      await this.recordFailure(props, err instanceof Error ? err.message : String(err));
      return null;
    }
    if (mailbox.lastSentCopyError) {
      mailbox.lastSentCopyError = null;
      mailbox.lastSentCopyErrorAt = null;
      await this.repository.updateSentCopyState(mailbox.getId(), { lastSentCopyError: null, lastSentCopyErrorAt: null }).catch(() => undefined);
    }
    return result;
  }

  private async recordFailure(props: SaveSentCopyProps, error: string): Promise<void> {
    const { mailbox } = props;
    mailbox.lastSentCopyError = error;
    mailbox.lastSentCopyErrorAt = this.now();
    await this.repository.updateSentCopyState(mailbox.getId(), { lastSentCopyError: error, lastSentCopyErrorAt: mailbox.lastSentCopyErrorAt }).catch(() => undefined);
    // An audit write that fails must not reach the send either
    await this.auditLog.execute({
      action: AuditAction.EMAIL_SENT_COPY_FAILED,
      entityType: 'email',
      entityId: mailbox.getId(),
      userId: null,
      workspaceId: mailbox.workspaceId,
      metadata: {
        reason: 'sent-copy-failed',
        to: Array.isArray(props.to) ? props.to : [props.to],
        subject: props.subject,
        messageId: props.messageId,
        mailboxId: mailbox.getId(),
        ...(mailbox.sentFolder && { folder: mailbox.sentFolder }),
        error,
      },
      category: AuditCategory.EMAIL,
      level: AuditLevel.WARNING,
      source: 'system',
    }).catch(() => undefined);
  }
}
