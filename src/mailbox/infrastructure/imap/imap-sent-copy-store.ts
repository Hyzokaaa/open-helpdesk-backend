import { Logger, OnModuleDestroy } from '@nestjs/common';
import { Mailbox } from '../../domain/entities/mailbox';
import { SentCopyResult, SentCopyStore } from '../../domain/sent-copy-store';
import { MailFolderEntry, pickSentFolder, SENT_FOLDER_IS_READ_FOLDER, SENT_FOLDER_NOT_FOUND, sameMailFolder } from '../../domain/mailbox-sent-copy';
import { imapConnectionOptions } from '../../../shared/infrastructure/imap-connection-options';
import { connectionErrorDetail } from '../../../shared/infrastructure/connection-error-detail';
import { KeyedSerialQueue } from './keyed-serial-queue';

/** Why a copy could not be saved, in words the mailbox settings can show. */
export class SentCopyError extends Error {}

/** The part of an ImapFlow client the store uses, so tests can hand it a fake. */
export interface SentCopyImapClient {
  usable: boolean;
  connect(): Promise<void>;
  list(): Promise<MailFolderEntry[]>;
  getMailboxLock(path: string, options?: { readOnly?: boolean }): Promise<{ release(): void }>;
  search(query: { header: Record<string, string> }, options?: { uid?: boolean }): Promise<number[] | false>;
  append(path: string, content: Buffer, flags?: string[], idate?: Date): Promise<unknown>;
  logout(): Promise<void>;
  close(): void;
  on(event: 'error', listener: (err: Error) => void): unknown;
}

export type SentCopyImapClientFactory = (mailbox: Mailbox) => SentCopyImapClient;

/** How long an unused connection stays open after the last copy. */
export const SENT_COPY_IDLE_MS = 60_000;

const logger = new Logger('ImapSentCopyStore');

/** A real ImapFlow connection with the mailbox's own IMAP settings, as the poller uses them. */
export const imapFlowClientFactory: SentCopyImapClientFactory = (mailbox) => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { ImapFlow } = require('imapflow');
  return new ImapFlow(imapConnectionOptions({
    host: mailbox.imapHost!,
    port: mailbox.imapPort,
    user: mailbox.imapUser!,
    pass: mailbox.imapPass!,
    encryption: mailbox.encryption,
    tls: mailbox.imapTls,
  }));
};

interface OpenConnection {
  client: SentCopyImapClient;
  /** The settings it was opened with: a mailbox whose settings changed gets a new connection. */
  settings: string;
  /** The Sent folder found on this connection; undefined until looked for, null when there is none. */
  detectedFolder: string | null | undefined;
  idleTimer: ReturnType<typeof setTimeout> | null;
}

/**
 * Saves the copies in the mailbox's Sent folder over IMAP (APPEND). One queue per mailbox, so its
 * copies are saved one at a time, in order, over one connection that is closed after a minute
 * without use. A copy already in the folder (same Message-ID) is not saved twice. The folder is
 * the one chosen, else the one the server marks as Sent; none found is an error, nothing is created.
 */
export class ImapSentCopyStore implements SentCopyStore, OnModuleDestroy {
  private readonly queue = new KeyedSerialQueue();
  private readonly connections = new Map<string, OpenConnection>();

  constructor(
    private readonly createClient: SentCopyImapClientFactory = imapFlowClientFactory,
    private readonly idleMs: number = SENT_COPY_IDLE_MS,
  ) {}

  save(mailbox: Mailbox, raw: Buffer, messageId: string, sentAt: Date): Promise<SentCopyResult> {
    const key = mailbox.getId();
    return this.queue.run(key, async () => {
      try {
        return await this.append(mailbox, raw, messageId, sentAt);
      } catch (err) {
        // A connection in an unknown state is not reused
        this.close(key);
        throw err instanceof SentCopyError ? err : new SentCopyError(connectionErrorDetail(err));
      } finally {
        this.closeWhenIdle(key);
      }
    });
  }

  onModuleDestroy(): void {
    for (const key of [...this.connections.keys()]) this.close(key);
  }

  /** Whether a connection of this mailbox is open (for tests and diagnostics). */
  hasConnection(mailboxId: string): boolean {
    return this.connections.has(mailboxId);
  }

  private async append(mailbox: Mailbox, raw: Buffer, messageId: string, sentAt: Date): Promise<SentCopyResult> {
    if (!mailbox.imapHost || !mailbox.imapUser || !mailbox.imapPass) {
      throw new SentCopyError(mailbox.imapPassUnreadable
        ? 'The saved password can no longer be read (the encryption key changed): enter it again'
        : 'The mailbox has no IMAP settings to save the copy with');
    }
    const connection = await this.connection(mailbox);

    let folder = mailbox.sentFolder;
    if (!folder) {
      if (connection.detectedFolder === undefined) connection.detectedFolder = pickSentFolder(await connection.client.list());
      folder = connection.detectedFolder;
    }
    if (!folder) throw new SentCopyError(SENT_FOLDER_NOT_FOUND);
    // Its own replies would come back as tickets
    if (sameMailFolder(folder, mailbox.imapFolder)) throw new SentCopyError(SENT_FOLDER_IS_READ_FOLDER);

    // Saved once: a retry of the same email (same Message-ID) finds it there
    const lock = await connection.client.getMailboxLock(folder, { readOnly: true });
    let found: number[] | false;
    try {
      found = await connection.client.search({ header: { 'message-id': messageId } });
    } finally {
      lock.release();
    }
    if (Array.isArray(found) && found.length > 0) return { outcome: 'already-there', folder };

    await connection.client.append(folder, raw, ['\\Seen'], sentAt);
    return { outcome: 'saved', folder };
  }

  private async connection(mailbox: Mailbox): Promise<OpenConnection> {
    const key = mailbox.getId();
    const settings = JSON.stringify([mailbox.imapHost, mailbox.imapPort, mailbox.imapUser, mailbox.imapPass, mailbox.encryption, mailbox.imapTls]);
    const open = this.connections.get(key);
    if (open && open.settings === settings && open.client.usable) {
      if (open.idleTimer) clearTimeout(open.idleTimer);
      open.idleTimer = null;
      return open;
    }
    if (open) this.close(key);

    const client = this.createClient(mailbox);
    client.on('error', (err: Error) => logger.warn(`IMAP [${mailbox.address}] Sent copy connection: ${err.message}`));
    try {
      await client.connect();
    } catch (err) {
      try { client.close(); } catch { /* already closed */ }
      throw err;
    }
    const connection: OpenConnection = { client, settings, detectedFolder: undefined, idleTimer: null };
    this.connections.set(key, connection);
    return connection;
  }

  private closeWhenIdle(key: string): void {
    const connection = this.connections.get(key);
    if (!connection) return;
    if (connection.idleTimer) clearTimeout(connection.idleTimer);
    connection.idleTimer = setTimeout(() => {
      // A copy queued meanwhile reuses it and sets a new timer when it is done
      if (!this.queue.isBusy(key)) this.close(key);
    }, this.idleMs);
    connection.idleTimer.unref?.();
  }

  private close(key: string): void {
    const connection = this.connections.get(key);
    if (!connection) return;
    this.connections.delete(key);
    if (connection.idleTimer) clearTimeout(connection.idleTimer);
    connection.client.logout().catch(() => {
      try { connection.client.close(); } catch { /* already closed */ }
    });
  }
}

