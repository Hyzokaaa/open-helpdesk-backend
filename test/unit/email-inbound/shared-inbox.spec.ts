import { EVERY_FEATURE } from '../../helpers/workspace-features';
import { processedEmailKey } from '../../../src/email-inbound/domain/processed-email-key';
import { ImapPollingService } from '../../../src/email-inbound/infrastructure/imap/imap-polling.service';
import { Workspace } from '../../../src/workspace/domain/entities/workspace';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';
import { MockAuditLogRepository } from '../../mocks/mock-audit-log.repository';

/** The processed-email marks as the real repository keeps them: per mailbox, with '*' standing for all */
class InMemoryProcessedEmails {
  readonly marks = new Set<string>();
  async exists(messageId: string, mailboxId: string) {
    return this.marks.has(`${messageId}|${mailboxId}`) || this.marks.has(`${messageId}|*`);
  }
  async markProcessed(messageId: string, mailboxId: string) {
    this.marks.add(`${messageId}|${mailboxId}`);
  }
}

const mailbox = (id: string, address: string) => ({
  getId: () => id, address, addressMode: 'address', acceptedAddresses: [], workspaceId: 'ws-1',
});

// Two mailboxes on one shared inbox, each for its own address (ventas@ and soporte@)
describe('Two mailboxes reading the same inbox', () => {
  let processed: InMemoryProcessedEmails;
  let routed: string[];
  let service: any;

  const message = { uid: 1, envelope: { messageId: '<m1@x.com>', subject: 'Help', from: 'c@x.com' }, body: '' };
  const parser = { parse: async () => ({ toAddresses: ['soporte@x.com'], fromAddress: 'c@x.com', subject: 'Help' }) };
  const router = (mailboxId: string) => ({ execute: async () => { routed.push(mailboxId); return { action: 'ticket-created', ticketId: 't-1' }; } });
  const handle = (box: ReturnType<typeof mailbox>) =>
    service.processMessage(message, parser, router(box.getId()), box.getId(), box.workspaceId, box);

  beforeEach(() => {
    processed = new InMemoryProcessedEmails();
    routed = [];
    service = new ImapPollingService(
      {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, new FakeIdGenerator() as any, {} as any, {} as any,
      processed as any, {} as any, {} as any, new MockAuditLogRepository() as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, EVERY_FEATURE, {} as any, {} as any, {} as any, { find: async () => null } as any, {} as any, {} as any, {} as any, {} as any,
    );
  });

  it('lets the mailbox the message is for take it, even after the other one skipped it', async () => {
    expect(await handle(mailbox('ventas', 'ventas@x.com'))).toBe('skipped');
    expect(await handle(mailbox('soporte', 'soporte@x.com'))).toBe('created');
    expect(routed).toEqual(['soporte']);
  });

  it('still takes each message once per mailbox', async () => {
    await handle(mailbox('soporte', 'soporte@x.com'));
    expect(await handle(mailbox('soporte', 'soporte@x.com'))).toBe('skipped');
    expect(routed).toEqual(['soporte']);
  });

  it('marks what an import of old mail brings in, not what a poll does', async () => {
    const box = { ...mailbox('soporte', 'soporte@x.com'), getId: () => 'soporte', imapHost: 'imap.x.com', imapUser: 'u', imapPass: 'p' };
    const taken: unknown[] = [];
    service.mailboxRepository = { findById: async () => box };
    service.fetchMessages = async () => [{ ...message, body: 'Subject: Help\r\nFrom: c@x.com\r\nTo: soporte@x.com\r\n\r\nHi', envelope: { ...message.envelope, to: ['soporte@x.com'] } }];
    service.rivalsOf = async () => [];
    service.createRouter = () => ({ execute: async (parsed: { oldMail?: boolean }) => { taken.push(parsed.oldMail); return { action: 'ticket-created', ticketId: 't-1' }; } });

    await service.importMailbox('soporte', null);
    processed.marks.clear();
    await service.importMailbox('soporte', null, true);
    expect(taken).toEqual([true, undefined]);
  });

  describe('polled from an earlier moment than it was connected', () => {
    const CONNECTED = new Date('2026-12-10T09:00:00.400Z');
    let taken: { oldMail?: boolean; withoutCustomerEmails?: boolean }[];

    /** One poll of a mailbox connected on the 10th that finds an email received at `internalDate`. */
    const poll = async (internalDate: string | null, extra: { box?: object; sent?: string; workspace?: Workspace } = {}) => {
      const box = { ...mailbox('soporte', 'soporte@x.com'), imapHost: 'h', imapUser: 'u', imapPass: 'p', postProcessAction: 'none', readFrom: null, createdAt: CONNECTED, ...extra.box };
      const state = { mailboxId: 'soporte', configHash: '', timer: null as NodeJS.Timeout | null, processing: false, backoff: 1000, lastPollTime: null };
      service.pollers.set('soporte', state);
      service.mailboxRepository = { updateSyncState: async () => undefined };
      service.workspaceRepository = { findById: async () => extra.workspace ?? null };
      service.rivalsOf = async () => [];
      service.fetchMessages = async () => [{
        uid: 1, body: 'Subject: Help\r\n\r\nHi', internalDate: internalDate && new Date(internalDate),
        envelope: { ...message.envelope, to: ['soporte@x.com'], cc: [], date: extra.sent ? new Date(extra.sent) : undefined },
      }];
      service.createRouter = () => ({ execute: async (parsed: any) => { taken.push(parsed); return { action: 'ticket-created', ticketId: 't-1' }; } });
      await service.pollMailbox(box, state);
      if (state.timer) clearTimeout(state.timer);
      expect(taken).toHaveLength(1);
      return taken[0];
    };

    beforeEach(() => { taken = []; });

    it('marks what the server received before that as old mail', async () => {
      expect((await poll('2026-12-10T08:59:59.000Z')).oldMail).toBe(true);
    });

    it('goes by when the server received it, and by its own date only when the server does not say', async () => {
      expect((await poll('2026-12-11T08:00:00.000Z', { sent: '2026-11-01T08:00:00.000Z' })).oldMail).toBeUndefined();
      taken = [];
      processed.marks.clear();
      expect((await poll(null, { sent: '2026-11-01T08:00:00.000Z' })).oldMail).toBe(true);
    });

    // Read today, weeks after: a server down for a weekend, a mailbox paused or a held workspace all end in a first poll like this one
    it.each([
      ['the server was down', {}],
      ['the mailbox was paused', { box: { pausedAt: null, lastSyncAt: new Date('2026-12-10T10:00:00.000Z'), readFrom: new Date('2026-12-10T10:00:00.000Z') } }],
      ['"read from" was moved back to before it was connected', { box: { readFrom: new Date('2026-11-01T00:00:00.000Z') } }],
    ])('never marks what arrived after it, however late it is read: %s', async (_why, extra) => {
      expect((await poll('2026-12-10T10:30:00.000Z', extra)).oldMail).toBeUndefined();
    });

    it('nor what waited out a suspension: only the customer is not written to', async () => {
      const workspace = new Workspace({
        id: 'ws-1', name: 'Acme', slug: 'acme', description: '',
        lastSuspensionStartedAt: new Date('2026-12-12T00:00:00.000Z'), lastSuspensionEndedAt: new Date('2026-12-20T00:00:00.000Z'),
      });
      const parsed = await poll('2026-12-13T10:00:00.000Z', { workspace });
      expect(parsed.withoutCustomerEmails).toBe(true);
      expect(parsed.oldMail).toBeUndefined();
    });
  });

  it('treats a message marked before mailboxes kept their own marks as already taken by all', async () => {
    processed.marks.add('<m1@x.com>|*');
    expect(await handle(mailbox('soporte', 'soporte@x.com'))).toBe('skipped');
    expect(routed).toEqual([]);
  });
});

// Scripts and monitors that leave out the Message-ID: each poll used to open the same ticket again
describe('An email without a Message-ID', () => {
  const raw = 'From: monitor@x.com\r\nTo: soporte@x.com\r\nSubject: Disk full\r\n\r\nThe disk is at 95%.';

  it('is told apart by a fingerprint of the whole message', () => {
    expect(processedEmailKey(null, raw)).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(processedEmailKey(undefined, raw)).toBe(processedEmailKey('  ', raw));
    expect(processedEmailKey(null, raw)).not.toBe(processedEmailKey(null, raw.replace('95', '96')));
  });

  it('keeps the Message-ID when there is one, and has no key without either', () => {
    expect(processedEmailKey('<m1@x.com>', raw)).toBe('<m1@x.com>');
    expect(processedEmailKey(null, '')).toBeNull();
  });

  it('opens one ticket, not one per poll', async () => {
    const processed = new InMemoryProcessedEmails();
    const routed: string[] = [];
    const service: any = new ImapPollingService(
      {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, new FakeIdGenerator() as any, {} as any, {} as any,
      processed as any, {} as any, {} as any, new MockAuditLogRepository() as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, EVERY_FEATURE, {} as any, {} as any, {} as any, { find: async () => null } as any, {} as any, {} as any, {} as any, {} as any,
    );
    const box = mailbox('soporte', 'soporte@x.com');
    const message = { uid: 7, envelope: { messageId: undefined, subject: 'Disk full', from: 'monitor@x.com' }, body: raw };
    const parser = { parse: async () => ({ toAddresses: ['soporte@x.com'], fromAddress: 'monitor@x.com', subject: 'Disk full' }) };
    const router = { execute: async () => { routed.push('soporte'); return { action: 'ticket-created', ticketId: 't-1' }; } };

    expect(await service.processMessage(message, parser, router, box.getId(), box.workspaceId, box)).toBe('created');
    expect(await service.processMessage(message, parser, router, box.getId(), box.workspaceId, box)).toBe('skipped');
    expect(routed).toEqual(['soporte']);
  });
});
