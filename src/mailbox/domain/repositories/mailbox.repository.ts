import { Mailbox } from '../entities/mailbox';
import { MailboxType } from '../enums/mailbox-type.enum';

/** What a poll of the mailbox leaves behind. */
export interface MailboxSyncState {
  lastSyncAt?: Date | null;
  lastSyncDuration?: number | null;
  lastError: string | null;
}

export interface MailboxRepository {
  create(mailbox: Mailbox): Promise<void>;
  findById(id: string): Promise<Mailbox | null>;
  findByAddress(address: string): Promise<Mailbox | null>;
  findByWorkspaceId(workspaceId: string): Promise<Mailbox | null>;
  findAllByWorkspaceId(workspaceId: string): Promise<Mailbox[]>;
  findAllByType(type: MailboxType): Promise<Mailbox[]>;
  update(mailbox: Mailbox): Promise<void>;
  /** Only the poll's outcome: a poller never writes back the settings it read when it started. */
  updateSyncState(id: string, state: MailboxSyncState): Promise<void>;
  /** Only the last send failure, so a send never overwrites what the poller just saved. */
  updateSendState(id: string, state: { lastSendError: string | null; lastSendErrorAt: Date | null }): Promise<void>;
  /** Only the last failure to save a copy in the Sent folder, for the same reason. */
  updateSentCopyState(id: string, state: { lastSentCopyError: string | null; lastSentCopyErrorAt: Date | null }): Promise<void>;
  delete(id: string): Promise<void>;
}
