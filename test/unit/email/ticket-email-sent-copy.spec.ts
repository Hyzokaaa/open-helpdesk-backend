jest.mock('../../../src/email/domain/workspace-email-send', () => ({
  sendViaWorkspaceSmtp: jest.fn(),
}));

import { sendViaWorkspaceSmtp } from '../../../src/email/domain/workspace-email-send';
import { SendTicketEmail } from '../../../src/email/domain/services/ticket-email-send';
import { Mailbox } from '../../../src/mailbox/domain/entities/mailbox';
import { MailboxSendMode } from '../../../src/mailbox/domain/enums/mailbox-send-mode.enum';
import { MailboxType } from '../../../src/mailbox/domain/enums/mailbox-type.enum';
import { SaveSentCopy } from '../../../src/mailbox/domain/services/mailbox-save-sent-copy';
import { SentCopyResult, SentCopyStore } from '../../../src/mailbox/domain/sent-copy-store';
import { WorkspaceEmailSender } from '../../../src/workspace/domain/entities/workspace-email-sender';
import { CreateAuditLogEntry } from '../../../src/audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../src/audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../src/audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../src/audit-log/domain/enums/audit-level.enum';
import { MockMailboxRepository } from '../../mocks/mock-mailbox.repository';
import { MockAuditLogRepository } from '../../mocks/mock-audit-log.repository';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';

const smtp = sendViaWorkspaceSmtp as jest.Mock;

/** A Sent folder in memory: what was saved, or the error it fails with. */
class FakeSentCopyStore implements SentCopyStore {
  saved: { mailboxId: string; raw: Buffer; messageId: string; sentAt: Date }[] = [];
  failWith: Error | null = null;
  outcome: SentCopyResult['outcome'] = 'saved';

  async save(mailbox: Mailbox, raw: Buffer, messageId: string, sentAt: Date): Promise<SentCopyResult> {
    if (this.failWith) throw this.failWith;
    this.saved.push({ mailboxId: mailbox.getId(), raw, messageId, sentAt });
    return { outcome: this.outcome, folder: 'Sent' };
  }
}

const mailbox = (extra: Partial<ConstructorParameters<typeof Mailbox>[0]> = {}) => new Mailbox({
  id: 'mb-abuse', address: 'abuse@itss.example', workspaceId: 'ws', isActive: true, type: MailboxType.IMAP,
  imapHost: 'mail.itss.example', imapPort: 993, imapUser: 'abuse@itss.example', imapPass: 'imap-secret',
  sendMode: MailboxSendMode.OWN_SMTP, smtpHost: 'mail.itss.example', smtpPort: 465, saveSentCopy: true, ...extra,
});
const workspaceSender = new WorkspaceEmailSender({
  id: 's1', workspaceId: 'ws', smtpHost: 'relay.itss.example', smtpPort: 587, smtpUser: 'helpdesk', smtpPass: 'relay-secret', smtpFrom: 'support@itss.example', fromName: 'ITSS Support',
});

const raw = Buffer.from('Message-ID: <reply-1@itss.example>\r\n\r\nHello');
const sentAt = new Date('2026-11-28T10:00:00.000Z');
const failedAt = new Date('2026-11-28T10:00:05.000Z');
const sentOk = () => ({ success: true, messageId: '<reply-1@itss.example>', response: '250 OK', sentMessage: { raw, messageId: '<reply-1@itss.example>', sentAt } });
const params = { to: ['customer@example.com'], subject: 'Re: abuse', html: '<p>x</p>' };

function setup(mailboxes: Mailbox[], sender: WorkspaceEmailSender | null = workspaceSender) {
  const repo = new MockMailboxRepository();
  for (const m of mailboxes) repo.seed(m);
  const store = new FakeSentCopyStore();
  const audit = new MockAuditLogRepository();
  const save = new SaveSentCopy(store, repo, new CreateAuditLogEntry(new FakeIdGenerator(), audit), () => failedAt);
  const global = { send: jest.fn(async () => ({ success: true })) };
  const service = new SendTicketEmail(global as any, repo, { findByWorkspaceId: async () => sender } as any, save);
  return { service, store, repo, audit, global };
}

beforeEach(() => smtp.mockReset());

describe('Saving a copy of a ticket email in the mailbox Sent folder', () => {
  it('saves the exact message that was sent, after a successful send as the mailbox', async () => {
    const { service, store } = setup([mailbox()]);
    smtp.mockResolvedValueOnce(sentOk());

    const result = await service.send(await service.resolve('ws', 'mb-abuse'), params);

    expect(store.saved).toEqual([{ mailboxId: 'mb-abuse', raw, messageId: '<reply-1@itss.example>', sentAt }]);
    expect(store.saved[0].raw).toBe(raw);
    // The caller gets the outcome only, never the message itself
    expect(result).toEqual({ success: true, messageId: '<reply-1@itss.example>', response: '250 OK', via: 'mailbox', mailboxId: 'mb-abuse' });
  });

  it('also when the workspace sender is linked to the mailbox: the copy goes where it was sent from', async () => {
    const linked = mailbox({ sendMode: MailboxSendMode.OWN_SMTP, smtpHost: 'mail.itss.example', smtpPort: 465 });
    const receiving = mailbox({ id: 'mb-sales', address: 'sales@itss.example', sendMode: MailboxSendMode.WORKSPACE });
    const { service, store } = setup([linked, receiving], new WorkspaceEmailSender({ id: 's', workspaceId: 'ws', smtpHost: '', smtpPort: 0, smtpUser: '', smtpPass: '', smtpFrom: '', mailboxId: 'mb-abuse', mailbox: linked }));
    smtp.mockResolvedValueOnce(sentOk());
    const sender = await service.resolve('ws', 'mb-sales');
    expect(sender.via).toBe('workspace');
    await service.send(sender, params);
    expect(store.saved).toHaveLength(1);
    expect(store.saved[0].mailboxId).toBe('mb-abuse');
  });

  it('never for a notice to the agents: it is not the customer\'s conversation', async () => {
    const { service, store } = setup([mailbox()]);
    smtp.mockResolvedValueOnce(sentOk());
    await service.send(await service.resolve('ws', 'mb-abuse'), params, { toTeam: true });
    expect(store.saved).toEqual([]);
  });

  it('goes to the mailbox of the address it sends as, when that is one of the workspace\'s, with that mailbox\'s setting', async () => {
    const sales = mailbox({ fromAddress: 'noreply@itss.example' });
    const noreply = mailbox({ id: 'mb-noreply', address: 'noreply@itss.example', saveSentCopy: true });
    const { service, store } = setup([sales, noreply]);
    smtp.mockResolvedValueOnce(sentOk());
    const sender = await service.resolve('ws', 'mb-abuse');
    expect(sender.config?.from).toBe('noreply@itss.example');
    await service.send(sender, params);
    expect(store.saved.map((c) => c.mailboxId)).toEqual(['mb-noreply']);
  });

  it('is not saved anywhere when the address it sends as is not one of the workspace\'s mailboxes', async () => {
    const { service, store } = setup([mailbox({ fromAddress: 'noreply@elsewhere.example' })]);
    smtp.mockResolvedValueOnce(sentOk());
    await service.send(await service.resolve('ws', 'mb-abuse'), params);
    expect(store.saved).toEqual([]);
  });

  it('never when the send failed', async () => {
    const { service, store, repo } = setup([mailbox()]);
    smtp.mockResolvedValueOnce({ success: false, error: 'Authentication failed' });

    const result = await service.send(await service.resolve('ws', 'mb-abuse'), params);

    expect(result).toMatchObject({ success: false, via: 'mailbox' });
    expect(store.saved).toEqual([]);
    expect((await repo.findById('mb-abuse'))!.lastSentCopyError).toBeNull();
  });

  it('never when the mailbox does not save copies', async () => {
    const { service, store } = setup([mailbox({ saveSentCopy: false })]);
    smtp.mockResolvedValueOnce(sentOk());
    await service.send(await service.resolve('ws', 'mb-abuse'), params);
    expect(store.saved).toEqual([]);
  });

  it('never when the email goes out as the workspace or the installation', async () => {
    const asWorkspace = setup([mailbox({ sendMode: MailboxSendMode.WORKSPACE })]);
    smtp.mockResolvedValueOnce(sentOk());
    const sender = await asWorkspace.service.resolve('ws', 'mb-abuse');
    expect(sender.via).toBe('workspace');
    const result = await asWorkspace.service.send(sender, params);
    expect(asWorkspace.store.saved).toEqual([]);
    expect(result).not.toHaveProperty('sentMessage');

    const global = setup([], null);
    const globalSender = await global.service.resolve('ws', null);
    expect(globalSender.via).toBe('global');
    await global.service.send(globalSender, params);
    expect(global.store.saved).toEqual([]);
    expect(smtp).toHaveBeenCalledTimes(1);
  });

  it('a failed copy leaves the send as it was: not resent, not failed, the send error untouched', async () => {
    const { service, store, repo, global } = setup([mailbox()]);
    store.failWith = new Error('No Sent folder found: choose one');
    smtp.mockResolvedValueOnce(sentOk());

    const result = await service.send(await service.resolve('ws', 'mb-abuse'), params);

    expect(result).toEqual({ success: true, messageId: '<reply-1@itss.example>', response: '250 OK', via: 'mailbox', mailboxId: 'mb-abuse' });
    expect(smtp).toHaveBeenCalledTimes(1);
    expect(global.send).not.toHaveBeenCalled();
    const saved = (await repo.findById('mb-abuse'))!;
    expect(saved.lastSendError).toBeNull();
    expect(saved.lastSentCopyError).toBe('No Sent folder found: choose one');
    expect(saved.lastSentCopyErrorAt).toEqual(failedAt);
  });

  it('records the failure in the audit log at WARNING, email category, with the reason', async () => {
    const { service, store, audit } = setup([mailbox({ sentFolder: 'Sent Items' })]);
    store.failWith = new Error('NO [TRYCREATE] Mailbox does not exist');
    smtp.mockResolvedValueOnce(sentOk());

    await service.send(await service.resolve('ws', 'mb-abuse'), params);

    expect(audit.entries).toHaveLength(1);
    const [entry] = audit.entries;
    expect(entry.action).toBe(AuditAction.EMAIL_SENT_COPY_FAILED);
    expect(entry.action).toBe('email-sent-copy-failed');
    expect(entry.category).toBe(AuditCategory.EMAIL);
    expect(entry.level).toBe(AuditLevel.WARNING);
    expect(entry.workspaceId).toBe('ws');
    expect(entry.entityType).toBe('email');
    expect(entry.entityId).toBe('mb-abuse');
    expect(entry.userId).toBeNull();
    expect(entry.metadata).toEqual({
      reason: 'sent-copy-failed',
      to: ['customer@example.com'],
      subject: 'Re: abuse',
      messageId: '<reply-1@itss.example>',
      mailboxId: 'mb-abuse',
      folder: 'Sent Items',
      error: 'NO [TRYCREATE] Mailbox does not exist',
    });
  });

  it('clears the recorded failure once a copy is saved, and records nothing then', async () => {
    const { service, store, repo, audit } = setup([mailbox({ lastSentCopyError: 'No Sent folder found: choose one', lastSentCopyErrorAt: failedAt })]);
    smtp.mockResolvedValueOnce(sentOk());

    await service.send(await service.resolve('ws', 'mb-abuse'), params);

    expect(store.saved).toHaveLength(1);
    const saved = (await repo.findById('mb-abuse'))!;
    expect(saved.lastSentCopyError).toBeNull();
    expect(saved.lastSentCopyErrorAt).toBeNull();
    expect(audit.entries).toEqual([]);
  });

  it('a copy already in the folder counts as saved: the failure is cleared too', async () => {
    const { service, store, repo } = setup([mailbox({ lastSentCopyError: 'Timeout', lastSentCopyErrorAt: failedAt })]);
    store.outcome = 'already-there';
    smtp.mockResolvedValueOnce(sentOk());
    await service.send(await service.resolve('ws', 'mb-abuse'), params);
    expect((await repo.findById('mb-abuse'))!.lastSentCopyError).toBeNull();
  });

  it('a failed audit or state write never reaches the send', async () => {
    const { service, store, repo } = setup([mailbox()]);
    store.failWith = new Error('Timeout');
    repo.updateSentCopyState = async () => { throw new Error('database down'); };
    smtp.mockResolvedValueOnce(sentOk());
    await expect(service.send(await service.resolve('ws', 'mb-abuse'), params)).resolves.toMatchObject({ success: true, via: 'mailbox' });
  });

  it('without a saver (a handler built by hand) it only sends', async () => {
    const repo = new MockMailboxRepository();
    repo.seed(mailbox());
    const service = new SendTicketEmail({ send: jest.fn() } as any, repo, { findByWorkspaceId: async () => null } as any);
    smtp.mockResolvedValueOnce(sentOk());
    await expect(service.send(await service.resolve('ws', 'mb-abuse'), params)).resolves.toMatchObject({ success: true, via: 'mailbox' });
  });
});
