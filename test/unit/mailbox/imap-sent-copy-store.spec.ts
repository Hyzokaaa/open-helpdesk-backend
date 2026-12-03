import { Mailbox } from '../../../src/mailbox/domain/entities/mailbox';
import { MailboxType } from '../../../src/mailbox/domain/enums/mailbox-type.enum';
import { MailFolderEntry } from '../../../src/mailbox/domain/mailbox-sent-copy';
import { ImapSentCopyStore, SentCopyImapClient } from '../../../src/mailbox/infrastructure/imap/imap-sent-copy-store';
import { KeyedSerialQueue } from '../../../src/mailbox/infrastructure/imap/keyed-serial-queue';

/** An IMAP server in memory: what was asked of it, in order. No network. */
class FakeImapClient implements SentCopyImapClient {
  usable = true;
  calls: string[] = [];
  appended: { path: string; content: Buffer; flags?: string[]; idate?: Date }[] = [];
  /** Message-IDs already in each folder. */
  stored = new Map<string, string[]>();
  failAppend: Error | null = null;
  failConnect: Error | null = null;
  /** Holds each append until released, to see whether two run at once. */
  appendGate: Promise<void> | null = null;
  running = 0;
  maxRunning = 0;

  constructor(private readonly folders: MailFolderEntry[]) {}

  async connect() {
    this.calls.push('connect');
    if (this.failConnect) throw this.failConnect;
  }
  async list() {
    this.calls.push('list');
    return this.folders;
  }
  async getMailboxLock(path: string, options?: { readOnly?: boolean }) {
    this.calls.push(`lock ${path}${options?.readOnly ? ' (read-only)' : ''}`);
    return { release: () => { this.calls.push(`release ${path}`); } };
  }
  async search(query: { header: Record<string, string> }) {
    const id = query.header['message-id'];
    this.calls.push(`search ${id}`);
    const found = [...this.stored.values()].some((ids) => ids.includes(id));
    return found ? [7] : [];
  }
  async append(path: string, content: Buffer, flags?: string[], idate?: Date) {
    this.running++;
    this.maxRunning = Math.max(this.maxRunning, this.running);
    this.calls.push(`append ${path}`);
    try {
      if (this.appendGate) await this.appendGate;
      if (this.failAppend) throw this.failAppend;
      this.appended.push({ path, content, flags, idate });
      return { destination: path };
    } finally {
      this.running--;
    }
  }
  async logout() { this.calls.push('logout'); this.usable = false; }
  close() { this.calls.push('close'); this.usable = false; }
  on() { return this; }
}

const SERVER_FOLDERS: MailFolderEntry[] = [
  { path: 'INBOX', specialUse: '\\Inbox', specialUseSource: 'name' },
  { path: 'Sent Messages', specialUse: '\\Sent', specialUseSource: 'name' },
  { path: 'Gesendet', specialUse: '\\Sent', specialUseSource: 'extension' },
];

const mailbox = (extra: Partial<ConstructorParameters<typeof Mailbox>[0]> = {}) => new Mailbox({
  id: 'mb-abuse', address: 'abuse@itss.example', workspaceId: 'ws', isActive: true, type: MailboxType.IMAP,
  imapHost: 'mail.itss.example', imapPort: 993, imapUser: 'abuse@itss.example', imapPass: 'imap-secret', imapFolder: 'INBOX',
  saveSentCopy: true, ...extra,
});

const raw = Buffer.from('Message-ID: <reply-1@itss.example>\r\nDate: Sat, 28 Nov 2026 10:00:00 +0000\r\n\r\nHello\r\n');
const sentAt = new Date('2026-11-28T10:00:00.000Z');

function setup(folders: MailFolderEntry[] = SERVER_FOLDERS, prepare?: (client: FakeImapClient, index: number) => void) {
  const clients: FakeImapClient[] = [];
  const created: Mailbox[] = [];
  const store = new ImapSentCopyStore((m) => {
    created.push(m);
    const client = new FakeImapClient(folders);
    prepare?.(client, clients.length);
    clients.push(client);
    return client;
  }, 60_000);
  return { store, clients, created };
}

afterEach(() => jest.useRealTimers());

describe('ImapSentCopyStore: the folder', () => {
  it('appends to the folder chosen, without listing the folders', async () => {
    const { store, clients } = setup();
    const result = await store.save(mailbox({ sentFolder: 'Archive/Sent' }), raw, '<reply-1@itss.example>', sentAt);

    expect(result).toEqual({ outcome: 'saved', folder: 'Archive/Sent' });
    expect(clients[0].calls).not.toContain('list');
    expect(clients[0].appended).toEqual([{ path: 'Archive/Sent', content: raw, flags: ['\\Seen'], idate: sentAt }]);
  });

  it('detects the Sent folder the server marks (extension over name) when none is chosen', async () => {
    const { store, clients } = setup();
    const result = await store.save(mailbox(), raw, '<reply-1@itss.example>', sentAt);
    expect(result).toEqual({ outcome: 'saved', folder: 'Gesendet' });
    expect(clients[0].appended[0].path).toBe('Gesendet');
  });

  it('falls back to a Sent folder guessed from its name', async () => {
    const { store, clients } = setup(SERVER_FOLDERS.filter((f) => f.path !== 'Gesendet'));
    await store.save(mailbox(), raw, '<reply-1@itss.example>', sentAt);
    expect(clients[0].appended[0].path).toBe('Sent Messages');
  });

  it('with no Sent folder, fails with the message to show and creates nothing', async () => {
    const { store, clients } = setup([{ path: 'INBOX' }, { path: 'Sent-ish' }]);
    await expect(store.save(mailbox(), raw, '<reply-1@itss.example>', sentAt)).rejects.toThrow('No Sent folder found: choose one');
    expect(clients[0].appended).toEqual([]);
    expect(clients[0].calls.filter((c) => c.startsWith('append') || c.startsWith('lock'))).toEqual([]);
  });

  it('never appends to the folder it reads, even if that is what was saved', async () => {
    const { store, clients } = setup();
    await expect(store.save(mailbox({ sentFolder: 'inbox' }), raw, '<reply-1@itss.example>', sentAt))
      .rejects.toThrow('The Sent folder cannot be the folder this mailbox reads');
    expect(clients[0].appended).toEqual([]);
  });

  it('fails without connecting when the mailbox has no IMAP password', async () => {
    const { store, clients } = setup();
    await expect(store.save(mailbox({ imapPass: null }), raw, '<reply-1@itss.example>', sentAt))
      .rejects.toThrow('The mailbox has no IMAP settings to save the copy with');
    expect(clients).toHaveLength(0);
  });
});

describe('ImapSentCopyStore: saved once', () => {
  it('searches the folder (read-only) for the Message-ID and skips the append when it is already there', async () => {
    const { store, clients } = setup();
    const box = mailbox({ sentFolder: 'Sent' });
    await store.save(box, raw, '<other@itss.example>', sentAt);
    clients[0].stored.set('Sent', ['<reply-1@itss.example>']);

    const result = await store.save(box, raw, '<reply-1@itss.example>', sentAt);

    expect(result).toEqual({ outcome: 'already-there', folder: 'Sent' });
    expect(clients[0].appended).toHaveLength(1);
    expect(clients[0].calls.slice(-3)).toEqual(['lock Sent (read-only)', 'search <reply-1@itss.example>', 'release Sent']);
  });

  it('searches before appending, and releases the folder before the append', async () => {
    const { store, clients } = setup();
    await store.save(mailbox({ sentFolder: 'Sent' }), raw, '<reply-1@itss.example>', sentAt);
    expect(clients[0].calls).toEqual(['connect', 'lock Sent (read-only)', 'search <reply-1@itss.example>', 'release Sent', 'append Sent']);
  });
});

describe('ImapSentCopyStore: one queue and one connection per mailbox', () => {
  it('runs the appends of a mailbox one at a time, in order, over one connection', async () => {
    let open!: () => void;
    const gate = new Promise<void>((resolve) => { open = resolve; });
    const { store, clients } = setup(SERVER_FOLDERS, (client) => { client.appendGate = gate; });
    const box = mailbox({ sentFolder: 'Sent' });

    const first = store.save(box, Buffer.from('one'), '<1@x>', sentAt);
    const second = store.save(box, Buffer.from('two'), '<2@x>', sentAt);
    await new Promise((resolve) => setImmediate(resolve));
    // The first append is held at the server: the second has not even searched yet
    expect(clients[0].calls).toEqual(['connect', 'lock Sent (read-only)', 'search <1@x>', 'release Sent', 'append Sent']);

    open();
    await Promise.all([first, second]);
    expect(clients).toHaveLength(1);
    expect(clients[0].maxRunning).toBe(1);
    expect(clients[0].appended.map((a) => a.content.toString())).toEqual(['one', 'two']);
    expect(clients[0].calls.filter((c) => c === 'connect')).toHaveLength(1);
  });

  it('a failed append does not stop the next one, which opens a new connection', async () => {
    const { store, clients } = setup(SERVER_FOLDERS, (client, index) => {
      if (index === 0) client.failAppend = new Error('NO [TRYCREATE] Mailbox does not exist');
    });
    const box = mailbox({ sentFolder: 'Sent' });
    const failing = store.save(box, raw, '<1@x>', sentAt);
    const next = store.save(box, raw, '<2@x>', sentAt);

    await expect(failing).rejects.toThrow('NO [TRYCREATE] Mailbox does not exist');
    await expect(next).resolves.toEqual({ outcome: 'saved', folder: 'Sent' });
    expect(clients).toHaveLength(2);
    expect(clients[0].calls).toContain('logout');
    expect(clients[1].appended).toHaveLength(1);
  });

  it('opens a new connection when the mailbox settings changed', async () => {
    const { store, clients, created } = setup();
    await store.save(mailbox({ sentFolder: 'Sent' }), raw, '<1@x>', sentAt);
    await store.save(mailbox({ sentFolder: 'Sent', imapPass: 'new-secret' }), raw, '<2@x>', sentAt);
    expect(clients).toHaveLength(2);
    expect(created[1].imapPass).toBe('new-secret');
    expect(clients[0].calls).toContain('logout');
  });

  it('keeps mailboxes apart: each has its own connection', async () => {
    const { store, clients } = setup();
    await Promise.all([
      store.save(mailbox({ sentFolder: 'Sent' }), raw, '<1@x>', sentAt),
      store.save(mailbox({ id: 'mb-billing', address: 'billing@itss.example', sentFolder: 'Sent' }), raw, '<2@x>', sentAt),
    ]);
    expect(clients).toHaveLength(2);
    expect(store.hasConnection('mb-abuse')).toBe(true);
    expect(store.hasConnection('mb-billing')).toBe(true);
  });

  it('closes the connection after a minute without use, not before', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    const { store, clients } = setup();
    await store.save(mailbox({ sentFolder: 'Sent' }), raw, '<1@x>', sentAt);
    // Let the queue forget the finished task
    await Promise.resolve();
    await Promise.resolve();

    jest.advanceTimersByTime(59_999);
    expect(store.hasConnection('mb-abuse')).toBe(true);
    expect(clients[0].calls).not.toContain('logout');

    jest.advanceTimersByTime(1);
    expect(store.hasConnection('mb-abuse')).toBe(false);
    expect(clients[0].calls).toContain('logout');
  });

  it('reuses the open connection for a copy sent within the minute', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    const { store, clients } = setup();
    await store.save(mailbox({ sentFolder: 'Sent' }), raw, '<1@x>', sentAt);
    jest.advanceTimersByTime(30_000);
    await store.save(mailbox({ sentFolder: 'Sent' }), raw, '<2@x>', sentAt);
    expect(clients).toHaveLength(1);
    expect(clients[0].calls.filter((c) => c === 'connect')).toHaveLength(1);
  });

  it('passes a connection failure on with the server words and keeps no connection', async () => {
    const { store, clients } = setup(SERVER_FOLDERS, (client) => { client.failConnect = new Error('Invalid credentials (Failure)'); });
    await expect(store.save(mailbox(), raw, '<1@x>', sentAt)).rejects.toThrow('Invalid credentials (Failure)');
    expect(store.hasConnection('mb-abuse')).toBe(false);
    expect(clients[0].calls).toContain('close');
    expect(clients[0].appended).toEqual([]);
  });
});

describe('KeyedSerialQueue', () => {
  it('runs tasks of one key in order, one at a time, and keeps going after a failure', async () => {
    const queue = new KeyedSerialQueue();
    const log: string[] = [];
    const task = (name: string, fail = false) => async () => {
      log.push(`start ${name}`);
      await new Promise((resolve) => setImmediate(resolve));
      log.push(`end ${name}`);
      if (fail) throw new Error(name);
      return name;
    };
    const results = await Promise.allSettled([queue.run('a', task('1')), queue.run('a', task('2', true)), queue.run('a', task('3'))]);
    expect(log).toEqual(['start 1', 'end 1', 'start 2', 'end 2', 'start 3', 'end 3']);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected', 'fulfilled']);
    await new Promise((resolve) => setImmediate(resolve));
    expect(queue.isBusy('a')).toBe(false);
  });
});
