import { Mailbox } from '../entities/mailbox';
import { MailboxRepository } from '../repositories/mailbox.repository';

export interface RecordMailboxSendProps {
  mailbox: Mailbox;
  /** How the send that went through the mailbox's server ended. */
  result: { success: boolean; error?: string };
}

/**
 * Notes on the mailbox how the last send through its server went: a failure, with why, until a send
 * works and clears it, so the mailbox's card says so. For every email that goes out through the
 * mailbox's server: as itself, or as the workspace sender linked to it. Writing it down never
 * changes the send: a write that fails is left alone.
 */
export class RecordMailboxSend {
  constructor(
    private readonly repository: Pick<MailboxRepository, 'updateSendState'>,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(props: RecordMailboxSendProps): Promise<void> {
    const { mailbox, result } = props;
    if (!result.success) {
      const error = result.error ?? 'Send failed';
      mailbox.lastSendError = error;
      mailbox.lastSendErrorAt = this.now();
      await this.repository.updateSendState(mailbox.getId(), { lastSendError: error, lastSendErrorAt: mailbox.lastSendErrorAt }).catch(() => undefined);
      return;
    }
    if (!mailbox.lastSendError) return;
    mailbox.lastSendError = null;
    mailbox.lastSendErrorAt = null;
    await this.repository.updateSendState(mailbox.getId(), { lastSendError: null, lastSendErrorAt: null }).catch(() => undefined);
  }
}
