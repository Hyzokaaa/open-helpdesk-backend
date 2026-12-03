import { Mailbox } from './entities/mailbox';

/** What happened to the copy: saved now, or already in the folder (same Message-ID), so left alone. */
export interface SentCopyResult {
  outcome: 'saved' | 'already-there';
  /** The folder it is in. */
  folder: string;
}

/**
 * Where the copies of what a mailbox sends are kept: its Sent folder. `raw` is the message exactly
 * as it was sent; `sentAt` is its internal date. Throws when the copy could not be saved.
 */
export interface SentCopyStore {
  save(mailbox: Mailbox, raw: Buffer, messageId: string, sentAt: Date): Promise<SentCopyResult>;
}
