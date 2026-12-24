import { DomainValidationError } from '../../../src/shared/domain/errors';
import { DEFAULT_POLL_INTERVAL, ensurePollInterval } from '../../../src/shared/domain/mail-address';
import { arrivedBeforeConnecting, ensureReadFromNotInFuture, imapSearchSince, isReadable, parseReadFrom, readFromSincePaused, readSince } from '../../../src/mailbox/domain/mailbox-read-from';
import { MailboxSendMode } from '../../../src/mailbox/domain/enums/mailbox-send-mode.enum';
import { Mailbox } from '../../../src/mailbox/domain/entities/mailbox';
import { MailboxType } from '../../../src/mailbox/domain/enums/mailbox-type.enum';
import { CreateImapMailbox } from '../../../src/mailbox/domain/services/mailbox-create-imap';
import { UpdateMailbox } from '../../../src/mailbox/domain/services/mailbox-update';
import { TicketCustomerNotice as Notice } from '../../../src/ticket/domain/enums/ticket-customer-notice.enum';
import { TypeOrmMailboxRepository } from '../../../src/mailbox/infrastructure/typeorm/repositories/typeorm-mailbox.repository';
import { MockMailboxRepository } from '../../mocks/mock-mailbox.repository';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';

const WS = 'ws-1';
const READ_FROM = new Date('2026-11-28T10:15:00.000Z');
const NOW = new Date('2026-11-28T12:00:00.000Z');

describe('Read emails from: what the IMAP poll asks for', () => {
  it('starts at "read from" on the first poll, also after a restart', () => {
    expect(readSince(null, READ_FROM)).toEqual(READ_FROM);
  });

  it('starts at the later of the last poll and "read from"', () => {
    const earlier = new Date('2026-11-27T00:00:00.000Z');
    const later = new Date('2026-11-28T11:00:00.000Z');
    expect(readSince(earlier, READ_FROM)).toEqual(READ_FROM);
    expect(readSince(later, READ_FROM)).toEqual(later);
  });

  it('reads as before when nothing is set: the last poll, or the whole folder', () => {
    expect(readSince(null, null)).toBeNull();
    expect(readSince(READ_FROM, null)).toEqual(READ_FROM);
  });

  it('drops what arrived earlier the same day, by the exact time (SINCE only knows days)', () => {
    expect(isReadable(new Date('2026-11-28T08:00:00.000Z'), READ_FROM)).toBe(false);
    expect(isReadable(new Date('2026-11-28T10:14:59.999Z'), READ_FROM)).toBe(false);
    expect(isReadable(READ_FROM, READ_FROM)).toBe(true);
    expect(isReadable(new Date('2026-11-28T10:16:00.000Z'), READ_FROM)).toBe(true);
  });

  it('takes a message with no date only when nothing is set', () => {
    expect(isReadable(null, READ_FROM)).toBe(false);
    expect(isReadable(new Date('nonsense'), READ_FROM)).toBe(false);
    expect(isReadable(null, null)).toBe(true);
    expect(isReadable(new Date('2020-01-01T00:00:00.000Z'), null)).toBe(true);
  });

  it('tells old mail by when the mailbox was connected, to the second, as IMAP dates are', () => {
    const connected = new Date('2026-11-28T10:15:00.700Z');
    expect(arrivedBeforeConnecting(new Date('2026-11-28T10:14:59.000Z'), connected)).toBe(true);
    expect(arrivedBeforeConnecting(new Date('2026-11-28T10:15:00.000Z'), connected)).toBe(false);
    expect(arrivedBeforeConnecting(new Date('2026-12-28T10:15:00.000Z'), connected)).toBe(false);
    expect([arrivedBeforeConnecting(null, connected), arrivedBeforeConnecting(READ_FROM, null), arrivedBeforeConnecting(new Date('nonsense'), connected)]).toEqual([false, false, false]);
  });

  it('knows when a mailbox was connected from the database, and an edit never writes it', async () => {
    const saved: { createdAt?: Date }[] = [];
    const rows = { findOneBy: async () => ({ id: 'mb', address: 'a@x.com', workspaceId: WS, isActive: true, type: 'imap', createdAt: NOW }), save: async (m: object) => { saved.push(m); } };
    const repository = new TypeOrmMailboxRepository(rows as any, {} as any);
    const mailbox = (await repository.findById('mb'))!;
    expect(mailbox.createdAt).toEqual(NOW);
    await repository.update(mailbox);
    expect(saved[0].createdAt).toBeUndefined();
  });

  it('reads what a client sends: an instant, null for everything, absent to keep it', () => {
    expect(parseReadFrom('2026-11-28T10:15:00.000Z')).toEqual(READ_FROM);
    expect(parseReadFrom(null)).toBeNull();
    expect(parseReadFrom(undefined)).toBeUndefined();
    expect(() => parseReadFrom('yesterday-ish')).toThrow(DomainValidationError);
  });

  it('searches a day earlier than it reads, so no server zone hides a message; the exact filter keeps the rest out', () => {
    expect(imapSearchSince(READ_FROM)).toEqual(new Date('2026-11-27T10:15:00.000Z'));
    expect(imapSearchSince(null)).toBeNull();
    // A message the wider search brings back from before "read from" is still dropped
    expect(isReadable(new Date('2026-11-27T20:00:00.000Z'), READ_FROM)).toBe(false);
  });

  it('refuses a "read from" more than 5 minutes ahead of the server', () => {
    expect(() => ensureReadFromNotInFuture(new Date(NOW.getTime() + 5 * 60 * 1000), NOW)).not.toThrow();
    expect(() => ensureReadFromNotInFuture(new Date(NOW.getTime() + 5 * 60 * 1000 + 1), NOW)).toThrow('Read emails from: the date and time cannot be in the future');
    expect(() => ensureReadFromNotInFuture(null, NOW)).not.toThrow();
    expect(() => ensureReadFromNotInFuture(undefined, NOW)).not.toThrow();
  });
});

describe('Resuming "since it was paused"', () => {
  const PAUSED = new Date('2026-11-28T10:03:00.000Z');
  const LAST_POLL = new Date('2026-11-28T10:00:00.000Z');

  it('reads from the last good poll before the pause, so mail between that poll and the pause is not lost', () => {
    expect(readFromSincePaused({ pausedAt: PAUSED, lastSyncAt: LAST_POLL, readFrom: null })).toEqual(LAST_POLL);
  });

  it('reads from the pause when the last poll came after it', () => {
    const after = new Date('2026-11-28T10:05:00.000Z');
    expect(readFromSincePaused({ pausedAt: PAUSED, lastSyncAt: after, readFrom: null })).toEqual(PAUSED);
  });

  it('keeps its "read from" when it never read, or is not paused', () => {
    expect(readFromSincePaused({ pausedAt: PAUSED, lastSyncAt: null, readFrom: READ_FROM })).toEqual(READ_FROM);
    expect(readFromSincePaused({ pausedAt: PAUSED, lastSyncAt: null, readFrom: null })).toBeNull();
    expect(readFromSincePaused({ pausedAt: null, lastSyncAt: LAST_POLL, readFrom: READ_FROM })).toEqual(READ_FROM);
  });
});

describe('Connecting a mailbox', () => {
  const base = { workspaceId: WS, address: 'abuse@example.com', imapHost: 'imap.example.com', imapPort: 993, imapUser: 'u', imapPass: 'p' };
  const create = (extra: Partial<Parameters<CreateImapMailbox['execute']>[0]> = {}) => new CreateImapMailbox(new FakeIdGenerator(), new MockMailboxRepository()).execute({ ...base, ...extra });

  it('starts reading right away, everything on, every 5 minutes, reading the whole folder unless told', async () => {
    const mailbox = await create();
    expect(mailbox.isActive).toBe(true);
    expect(mailbox.pausedAt).toBeNull();
    expect(mailbox.readFrom).toBeNull();
    expect(mailbox.customerNotices).toEqual({ muted: [] });
    expect(mailbox.pollInterval).toBe(DEFAULT_POLL_INTERVAL);
    expect(DEFAULT_POLL_INTERVAL).toBe(300);
  });

  it('starts paused when asked, remembering since when', async () => {
    const mailbox = await create({ startPaused: true, now: NOW });
    expect(mailbox.isActive).toBe(false);
    expect(mailbox.pausedAt).toEqual(NOW);
  });

  it('keeps its "read from" and what its customers do not get', async () => {
    const mailbox = await create({ readFrom: READ_FROM, now: NOW, customerNotices: { muted: ['satisfaction-survey', 'received'] } });
    expect(mailbox.readFrom).toEqual(READ_FROM);
    expect(mailbox.customerNotices).toEqual({ muted: [Notice.RECEIVED, Notice.SATISFACTION_SURVEY] });
    expect((await create({ customerNotices: { muted: 'all' } })).customerNotices).toEqual({ muted: 'all' });
  });

  it('refuses an unknown kind of customer email', async () => {
    await expect(create({ customerNotices: { muted: ['marketing'] } })).rejects.toThrow(DomainValidationError);
  });

  it('refuses a "read from" in the future', async () => {
    await expect(create({ readFrom: new Date(NOW.getTime() + 60 * 60 * 1000), now: NOW })).rejects.toThrow(DomainValidationError);
  });

  it('saves how it sends with it, so its first tickets already reply that way', async () => {
    const mailbox = await create({
      sendMode: MailboxSendMode.OWN_SMTP, smtpHost: ' smtp.example.com ', smtpPort: 587, smtpUser: 'out', smtpPass: 'secret',
      smtpEncryption: 'starttls', fromName: ' Abuse desk ', replyFromAlias: false,
    });
    expect(mailbox.sendMode).toBe(MailboxSendMode.OWN_SMTP);
    expect(mailbox.smtpHost).toBe('smtp.example.com');
    expect(mailbox.smtpPort).toBe(587);
    expect(mailbox.smtpUser).toBe('out');
    expect(mailbox.smtpPass).toBe('secret');
    expect(mailbox.smtpEncryption).toBe('starttls');
    expect(mailbox.fromName).toBe('Abuse desk');
    expect(mailbox.replyFromAlias).toBe(false);
  });

  it('checks how it sends as an edit does, and saves nothing when it is refused', async () => {
    const repository = new MockMailboxRepository();
    const service = new CreateImapMailbox(new FakeIdGenerator(), repository);
    await expect(service.execute({ ...base, sendMode: MailboxSendMode.OWN_SMTP })).rejects.toThrow('Sending with its own server needs the SMTP host and port');
    await expect(service.execute({ ...base, sendMode: MailboxSendMode.OWN_SMTP, smtpHost: 'smtp.other.com', smtpPort: 587 }))
      .rejects.toThrow('Type the SMTP password: the IMAP password is only used when SMTP is on the same server');
    await expect(service.execute({ ...base, sendMode: 'carrier-pigeon' })).rejects.toThrow('Unknown way of sending');
    expect(await repository.findAllByWorkspaceId(WS)).toEqual([]);
    // Same server as IMAP: its password is taken, none to type
    expect((await service.execute({ ...base, sendMode: MailboxSendMode.OWN_SMTP, smtpHost: 'imap.example.com', smtpPort: 465 })).reusesImapPassword()).toBe(true);
  });

  it('sends as the workspace when nothing is said', async () => {
    expect((await create()).sendMode).toBe(MailboxSendMode.WORKSPACE);
  });

  it.each([29, 3601, 0, 1.5, -30])('refuses reading every %p seconds', async (pollInterval) => {
    await expect(create({ pollInterval })).rejects.toThrow('How often it is read must be a whole number of seconds from 30 to 3600');
  });

  it.each([30, 120, 300, 3600])('takes reading every %p seconds', async (pollInterval) => {
    expect((await create({ pollInterval })).pollInterval).toBe(pollInterval);
  });
});

describe('ensurePollInterval', () => {
  it.each([30, 3600])('takes the limit %p', (s) => expect(() => ensurePollInterval(s)).not.toThrow());
  it.each([29, 3601, '300', null, NaN])('refuses %p', (s) => expect(() => ensurePollInterval(s)).toThrow(DomainValidationError));
});

describe('Changing a mailbox: pause, resume, read from, customer emails', () => {
  let repository: MockMailboxRepository;
  let service: UpdateMailbox;

  beforeEach(() => {
    repository = new MockMailboxRepository();
    repository.seed(new Mailbox({
      id: 'mb', address: 'abuse@example.com', workspaceId: WS, isActive: true, type: MailboxType.IMAP,
      imapHost: 'imap.example.com', imapPort: 993, imapUser: 'u', imapPass: 'p', pollInterval: 10,
    }));
    service = new UpdateMailbox(repository);
  });

  it('remembers when it was paused, and forgets it when resumed from a chosen moment', async () => {
    const paused = await service.execute({ id: 'mb', workspaceId: WS, isActive: false, now: NOW });
    expect(paused.pausedAt).toEqual(NOW);

    // Pausing again keeps the first moment
    await service.execute({ id: 'mb', workspaceId: WS, isActive: false, now: new Date('2026-11-29T00:00:00.000Z') });
    expect((await repository.findById('mb'))!.pausedAt).toEqual(NOW);

    const resumed = await service.execute({ id: 'mb', workspaceId: WS, isActive: true, readFrom: NOW, now: NOW });
    expect(resumed.isActive).toBe(true);
    expect(resumed.pausedAt).toBeNull();
    expect(resumed.readFrom).toEqual(NOW);
  });

  it('resumes "since it was paused" from the last good poll before the pause, worked out by the server', async () => {
    const lastPoll = new Date('2026-11-28T11:50:00.000Z');
    const mailbox = (await repository.findById('mb'))!;
    mailbox.lastSyncAt = lastPoll;
    await repository.update(mailbox);
    await service.execute({ id: 'mb', workspaceId: WS, isActive: false, now: NOW });

    // It wins over a moment sent alongside it
    const resumed = await service.execute({ id: 'mb', workspaceId: WS, isActive: true, readFromSincePaused: true, readFrom: null, now: NOW });
    expect(resumed.isActive).toBe(true);
    expect(resumed.pausedAt).toBeNull();
    expect(resumed.readFrom).toEqual(lastPoll);
  });

  it('resuming "since it was paused" a mailbox that never read keeps its "read from"', async () => {
    await service.execute({ id: 'mb', workspaceId: WS, isActive: false, readFrom: READ_FROM, now: NOW });
    const resumed = await service.execute({ id: 'mb', workspaceId: WS, isActive: true, readFromSincePaused: true, now: NOW });
    expect(resumed.readFrom).toEqual(READ_FROM);
  });

  it('"since it was paused" changes nothing on a mailbox that is reading', async () => {
    await service.execute({ id: 'mb', workspaceId: WS, readFrom: READ_FROM, now: NOW });
    const same = await service.execute({ id: 'mb', workspaceId: WS, isActive: true, readFromSincePaused: true, now: NOW });
    expect(same.readFrom).toEqual(READ_FROM);
  });

  it('refuses a "read from" in the future, changing nothing', async () => {
    await expect(service.execute({ id: 'mb', workspaceId: WS, isActive: false, readFrom: new Date(NOW.getTime() + 10 * 60 * 1000), now: NOW }))
      .rejects.toThrow('Read emails from: the date and time cannot be in the future');
    const mailbox = (await repository.findById('mb'))!;
    expect(mailbox.isActive).toBe(true);
    expect(mailbox.readFrom).toBeNull();
  });

  it('keeps "read from" when it is not sent, and clears it with null', async () => {
    await service.execute({ id: 'mb', workspaceId: WS, readFrom: READ_FROM, now: NOW });
    await service.execute({ id: 'mb', workspaceId: WS, address: 'abuse@example.com' });
    expect((await repository.findById('mb'))!.readFrom).toEqual(READ_FROM);
    await service.execute({ id: 'mb', workspaceId: WS, readFrom: null });
    expect((await repository.findById('mb'))!.readFrom).toBeNull();
  });

  it('changes the customer emails template, and refuses an unknown kind changing nothing', async () => {
    await service.execute({ id: 'mb', workspaceId: WS, customerNotices: { muted: 'all' } });
    expect((await repository.findById('mb'))!.customerNotices).toEqual({ muted: 'all' });
    await expect(service.execute({ id: 'mb', workspaceId: WS, customerNotices: { muted: ['spam'] }, isActive: false })).rejects.toThrow(DomainValidationError);
    const mailbox = (await repository.findById('mb'))!;
    expect(mailbox.customerNotices).toEqual({ muted: 'all' });
    expect(mailbox.isActive).toBe(true);
  });

  it('keeps a saved interval outside the range until it is changed, then checks the new one', async () => {
    await service.execute({ id: 'mb', workspaceId: WS, address: 'abuse@example.com' });
    expect((await repository.findById('mb'))!.pollInterval).toBe(10);
    // Resent as it is (a form sends every field): still accepted
    expect((await service.execute({ id: 'mb', workspaceId: WS, pollInterval: 10 })).pollInterval).toBe(10);
    await expect(service.execute({ id: 'mb', workspaceId: WS, pollInterval: 5 })).rejects.toThrow(DomainValidationError);
    expect((await service.execute({ id: 'mb', workspaceId: WS, pollInterval: 600 })).pollInterval).toBe(600);
  });
});

describe('Read from: the exact boundaries', () => {
  it('starts at "read from" when the last poll is exactly that moment', () => {
    expect(readSince(new Date(READ_FROM.getTime()), READ_FROM)!.getTime()).toBe(READ_FROM.getTime());
    expect(readSince(new Date(READ_FROM.getTime() + 1), READ_FROM)!.getTime()).toBe(READ_FROM.getTime() + 1);
    expect(readSince(new Date(READ_FROM.getTime() - 1), READ_FROM)!.getTime()).toBe(READ_FROM.getTime());
  });

  it('searches exactly 24 hours before the later of the last poll and "read from"', () => {
    const lastPoll = new Date('2026-11-28T11:00:00.000Z');
    expect(imapSearchSince(readSince(lastPoll, READ_FROM))).toEqual(new Date('2026-11-27T11:00:00.000Z'));
    expect(imapSearchSince(readSince(null, READ_FROM))).toEqual(new Date('2026-11-27T10:15:00.000Z'));
    expect(imapSearchSince(readSince(null, null))).toBeNull();
  });

  it('takes a message one millisecond after "read from" and drops one a millisecond before', () => {
    expect(isReadable(new Date(READ_FROM.getTime() + 1), READ_FROM)).toBe(true);
    expect(isReadable(new Date(READ_FROM.getTime() - 1), READ_FROM)).toBe(false);
  });

  it('resuming since paused when the last poll is exactly the pause reads from that moment', () => {
    const at = new Date('2026-11-28T10:00:00.000Z');
    expect(readFromSincePaused({ pausedAt: at, lastSyncAt: new Date(at.getTime()), readFrom: READ_FROM })).toEqual(at);
  });
});

describe('Changing a mailbox: "read from" at the edge of the future', () => {
  let repository: MockMailboxRepository;
  let service: UpdateMailbox;

  beforeEach(() => {
    repository = new MockMailboxRepository();
    repository.seed(new Mailbox({
      id: 'mb', address: 'abuse@example.com', workspaceId: WS, isActive: true, type: MailboxType.IMAP,
      imapHost: 'imap.example.com', imapPort: 993, imapUser: 'u', imapPass: 'p', pollInterval: 300,
    }));
    service = new UpdateMailbox(repository);
  });

  it('takes exactly 5 minutes ahead of the server', async () => {
    const edge = new Date(NOW.getTime() + 5 * 60 * 1000);
    expect((await service.execute({ id: 'mb', workspaceId: WS, readFrom: edge, now: NOW })).readFrom).toEqual(edge);
  });

  it('refuses 5 minutes and 1 second ahead, changing nothing', async () => {
    await expect(service.execute({ id: 'mb', workspaceId: WS, readFrom: new Date(NOW.getTime() + 5 * 60 * 1000 + 1000), now: NOW }))
      .rejects.toThrow('Read emails from: the date and time cannot be in the future');
    expect((await repository.findById('mb'))!.readFrom).toBeNull();
  });

  it('refuses 5 minutes and 1 second ahead on a new mailbox too, and takes exactly 5 minutes', async () => {
    const create = new CreateImapMailbox(new FakeIdGenerator(), new MockMailboxRepository());
    const base = { workspaceId: WS, address: 'new@example.com', imapHost: 'imap.example.com', imapPort: 993, imapUser: 'u', imapPass: 'p', now: NOW };
    await expect(create.execute({ ...base, readFrom: new Date(NOW.getTime() + 5 * 60 * 1000 + 1000) })).rejects.toThrow(DomainValidationError);
    expect((await create.execute({ ...base, readFrom: new Date(NOW.getTime() + 5 * 60 * 1000) })).readFrom).toEqual(new Date(NOW.getTime() + 5 * 60 * 1000));
  });
});

describe('Resuming a paused mailbox', () => {
  let repository: MockMailboxRepository;
  let service: UpdateMailbox;
  const PAUSED_AT = new Date('2026-11-28T11:00:00.000Z');
  const LAST_POLL = new Date('2026-11-28T10:30:00.000Z');

  beforeEach(() => {
    repository = new MockMailboxRepository();
    repository.seed(new Mailbox({
      id: 'mb', address: 'abuse@example.com', workspaceId: WS, isActive: false, type: MailboxType.IMAP,
      imapHost: 'imap.example.com', imapPort: 993, imapUser: 'u', imapPass: 'p', pollInterval: 300,
      pausedAt: PAUSED_AT, readFrom: READ_FROM, lastSyncAt: LAST_POLL,
    }));
    service = new UpdateMailbox(repository);
  });

  it('with neither a moment nor "since paused" keeps its "read from"', async () => {
    const resumed = await service.execute({ id: 'mb', workspaceId: WS, isActive: true, now: NOW });
    expect(resumed.isActive).toBe(true);
    expect(resumed.pausedAt).toBeNull();
    expect(resumed.readFrom).toEqual(READ_FROM);
  });

  it('with a moment reads from it', async () => {
    const moment = new Date('2026-11-28T11:30:00.000Z');
    expect((await service.execute({ id: 'mb', workspaceId: WS, isActive: true, readFrom: moment, now: NOW })).readFrom).toEqual(moment);
  });

  it('with null reads everything', async () => {
    expect((await service.execute({ id: 'mb', workspaceId: WS, isActive: true, readFrom: null, now: NOW })).readFrom).toBeNull();
  });

  it('"since paused" takes the earlier of the pause and the last poll: the last poll here', async () => {
    const resumed = await service.execute({ id: 'mb', workspaceId: WS, isActive: true, readFromSincePaused: true, now: NOW });
    expect(resumed.readFrom).toEqual(LAST_POLL);
  });

  it('"since paused" takes the pause when the last poll came after it', async () => {
    (await repository.findById('mb'))!.lastSyncAt = new Date('2026-11-28T11:05:00.000Z');
    const resumed = await service.execute({ id: 'mb', workspaceId: WS, isActive: true, readFromSincePaused: true, now: NOW });
    expect(resumed.readFrom).toEqual(PAUSED_AT);
  });

  it('"since paused" without resuming changes nothing', async () => {
    const same = await service.execute({ id: 'mb', workspaceId: WS, readFromSincePaused: true, now: NOW });
    expect(same.isActive).toBe(false);
    expect(same.pausedAt).toEqual(PAUSED_AT);
    expect(same.readFrom).toEqual(READ_FROM);
  });

  it('pausing an active mailbox records the moment exactly', async () => {
    const m = (await repository.findById('mb'))!;
    m.isActive = true;
    m.pausedAt = null;
    const paused = await service.execute({ id: 'mb', workspaceId: WS, isActive: false, now: NOW });
    expect(paused.isActive).toBe(false);
    expect(paused.pausedAt).toEqual(NOW);
  });
});

describe('Poll interval: checked only when it changes', () => {
  const seeded = (pollInterval: number | null) => {
    const repository = new MockMailboxRepository();
    repository.seed(new Mailbox({
      id: 'mb', address: 'abuse@example.com', workspaceId: WS, isActive: true, type: MailboxType.IMAP,
      imapHost: 'imap.example.com', imapPort: 993, imapUser: 'u', imapPass: 'p', pollInterval,
    }));
    return { repository, service: new UpdateMailbox(repository) };
  };

  it.each([29, 3601, 30.5])('refuses changing it to %p, keeping the saved one', async (pollInterval) => {
    const { service, repository } = seeded(300);
    await expect(service.execute({ id: 'mb', workspaceId: WS, pollInterval })).rejects.toThrow(DomainValidationError);
    expect((await repository.findById('mb'))!.pollInterval).toBe(300);
  });

  it.each([30, 3600])('takes changing it to %p', async (pollInterval) => {
    const { service } = seeded(300);
    expect((await service.execute({ id: 'mb', workspaceId: WS, pollInterval })).pollInterval).toBe(pollInterval);
  });

  it('an old mailbox saved with 4000 s is edited without touching it, and resent as it is', async () => {
    const { service } = seeded(4000);
    expect((await service.execute({ id: 'mb', workspaceId: WS, fromName: 'Desk' })).pollInterval).toBe(4000);
    expect((await service.execute({ id: 'mb', workspaceId: WS, pollInterval: 4000 })).pollInterval).toBe(4000);
  });

  it('a new mailbox gets 300 s when nothing is said', async () => {
    const created = await new CreateImapMailbox(new FakeIdGenerator(), new MockMailboxRepository()).execute({
      workspaceId: WS, address: 'new@example.com', imapHost: 'imap.example.com', imapPort: 993, imapUser: 'u', imapPass: 'p',
    });
    expect(created.pollInterval).toBe(300);
  });
});
