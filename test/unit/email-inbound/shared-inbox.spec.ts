import { processedEmailKey } from '../../../src/email-inbound/domain/processed-email-key';
import { ImapPollingService } from '../../../src/email-inbound/infrastructure/imap/imap-polling.service';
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
      processed as any, {} as any, {} as any, new MockAuditLogRepository() as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, { find: async () => null } as any, {} as any, {} as any, {} as any, {} as any,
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
      processed as any, {} as any, {} as any, new MockAuditLogRepository() as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, { find: async () => null } as any, {} as any, {} as any, {} as any, {} as any,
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
