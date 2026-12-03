jest.mock('../../../src/email/domain/workspace-email-send', () => ({
  sendViaWorkspaceSmtp: jest.fn(),
}));

import { sendViaWorkspaceSmtp } from '../../../src/email/domain/workspace-email-send';
import { sendWorkspaceEmail } from '../../../src/email/domain/resolve-email-sender';
import { SendTicketEmail } from '../../../src/email/domain/services/ticket-email-send';
import { Mailbox } from '../../../src/mailbox/domain/entities/mailbox';
import { MailboxSendMode } from '../../../src/mailbox/domain/enums/mailbox-send-mode.enum';
import { MailboxType } from '../../../src/mailbox/domain/enums/mailbox-type.enum';
import { SaveSentCopy } from '../../../src/mailbox/domain/services/mailbox-save-sent-copy';
import { SentCopyResult, SentCopyStore } from '../../../src/mailbox/domain/sent-copy-store';
import { WorkspaceEmailSender } from '../../../src/workspace/domain/entities/workspace-email-sender';
import { linkSenderToMailbox } from '../../../src/workspace/domain/workspace-email-sender-mailbox';
import { CreateAuditLogEntry } from '../../../src/audit-log/domain/services/audit-log-create';
import { MockMailboxRepository } from '../../mocks/mock-mailbox.repository';
import { MockWorkspaceEmailSenderRepository } from '../../mocks/mock-workspace-email-sender.repository';
import { MockAuditLogRepository } from '../../mocks/mock-audit-log.repository';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';

const smtp = sendViaWorkspaceSmtp as jest.Mock;
const WS = 'ws';

class FakeSentCopyStore implements SentCopyStore {
  saved: { mailboxId: string; messageId: string }[] = [];
  async save(mailbox: Mailbox, _raw: Buffer, messageId: string): Promise<SentCopyResult> {
    this.saved.push({ mailboxId: mailbox.getId(), messageId });
    return { outcome: 'saved', folder: 'Sent' };
  }
}

const support = (extra: Partial<ConstructorParameters<typeof Mailbox>[0]> = {}) => new Mailbox({
  id: 'mb-support', address: 'support@acme.example', workspaceId: WS, isActive: true, type: MailboxType.IMAP,
  imapHost: 'mail.acme.example', imapPort: 993, imapUser: 'support@acme.example', imapPass: 'imap-secret',
  sendMode: MailboxSendMode.OWN_SMTP, smtpHost: 'smtp.acme.example', smtpPort: 587, smtpPass: 'smtp-secret', saveSentCopy: true, ...extra,
});

const raw = Buffer.from('Message-ID: <m1@acme.example>\r\n\r\nHello');
const sentOk = () => ({ success: true, messageId: '<m1@acme.example>', sentMessage: { raw, messageId: '<m1@acme.example>', sentAt: new Date() } });
const failed = () => ({ success: false, error: 'Authentication failed' });
const params = { to: ['someone@example.com'], subject: 'Hello', html: '<p>x</p>' };

/** The workspace sender linked to the support mailbox; a portal ticket (no mailbox) goes out as the workspace. */
function setup(mailbox = support()) {
  const mailboxes = new MockMailboxRepository();
  mailboxes.seed(mailbox);
  const senders = new MockWorkspaceEmailSenderRepository(mailboxes);
  const sender = new WorkspaceEmailSender({ id: 's1', workspaceId: WS, smtpHost: '', smtpPort: 0, smtpUser: '', smtpPass: '', smtpFrom: '' });
  linkSenderToMailbox(sender, mailbox);
  senders.seed(sender);
  const store = new FakeSentCopyStore();
  const save = new SaveSentCopy(store, mailboxes, new CreateAuditLogEntry(new FakeIdGenerator(), new MockAuditLogRepository()));
  const ticketEmail = new SendTicketEmail({ send: jest.fn() } as any, mailboxes, senders, save);
  return { mailboxes, senders, store, ticketEmail, mailbox };
}

beforeEach(() => smtp.mockReset());

describe('A ticket email sent through the mailbox the workspace sender is linked to', () => {
  it('notes a failure on that mailbox, and the next send that works clears it', async () => {
    const { ticketEmail, mailboxes } = setup();
    const sender = await ticketEmail.resolve(WS, null);
    expect(sender.via).toBe('workspace');

    smtp.mockResolvedValueOnce(failed());
    const result = await ticketEmail.send(sender, params);
    expect(result).toMatchObject({ success: false, via: 'workspace', mailboxId: 'mb-support' });
    const noted = (await mailboxes.findById('mb-support'))!;
    expect(noted.lastSendError).toBe('Authentication failed');
    expect(noted.lastSendErrorAt).toBeInstanceOf(Date);

    smtp.mockResolvedValueOnce(sentOk());
    await ticketEmail.send(await ticketEmail.resolve(WS, null), params);
    const cleared = (await mailboxes.findById('mb-support'))!;
    expect(cleared.lastSendError).toBeNull();
    expect(cleared.lastSendErrorAt).toBeNull();
  });

  it('is saved in its Sent folder when it keeps copies', async () => {
    const { ticketEmail, store } = setup();
    smtp.mockResolvedValueOnce(sentOk());
    await ticketEmail.send(await ticketEmail.resolve(WS, null), params);
    expect(store.saved).toEqual([{ mailboxId: 'mb-support', messageId: '<m1@acme.example>' }]);
  });

  it('is not saved when the mailbox keeps no copies, nor when the send failed', async () => {
    const noCopies = setup(support({ saveSentCopy: false }));
    smtp.mockResolvedValueOnce(sentOk());
    await noCopies.ticketEmail.send(await noCopies.ticketEmail.resolve(WS, null), params);
    expect(noCopies.store.saved).toEqual([]);

    const failing = setup();
    smtp.mockResolvedValueOnce(failed());
    await failing.ticketEmail.send(await failing.ticketEmail.resolve(WS, null), params);
    expect(failing.store.saved).toEqual([]);
  });

  it('a sender with a server of its own notes nothing on any mailbox', async () => {
    const { ticketEmail, mailboxes, senders, store } = setup();
    const own = (await senders.findByWorkspaceId(WS))!;
    own.mailboxId = null;
    own.smtpHost = 'relay.acme.example';
    own.smtpPort = 587;
    own.smtpFrom = 'no-reply@acme.example';
    smtp.mockResolvedValueOnce(failed());

    const result = await ticketEmail.send(await ticketEmail.resolve(WS, null), params);
    expect(result).not.toHaveProperty('mailboxId');
    expect((await mailboxes.findById('mb-support'))!.lastSendError).toBeNull();
    expect(store.saved).toEqual([]);
  });
});

describe('A notice to the team or an invitation sent through the linked mailbox', () => {
  it('notes a failure on that mailbox and clears it on the next send that works', async () => {
    const { senders, mailboxes } = setup();
    const global = { send: jest.fn() };

    smtp.mockResolvedValueOnce(failed());
    const result = await sendWorkspaceEmail(global as any, await senders.findByWorkspaceId(WS), params, mailboxes);
    expect(result).toMatchObject({ success: false, via: 'workspace', mailboxId: 'mb-support' });
    expect((await mailboxes.findById('mb-support'))!.lastSendError).toBe('Authentication failed');

    smtp.mockResolvedValueOnce(sentOk());
    await sendWorkspaceEmail(global as any, await senders.findByWorkspaceId(WS), params, mailboxes);
    expect((await mailboxes.findById('mb-support'))!.lastSendError).toBeNull();
    expect(global.send).not.toHaveBeenCalled();
  });

  it('is never saved in its Sent folder: only the conversations of tickets are', async () => {
    const { senders, mailboxes } = setup();
    const append = jest.spyOn(FakeSentCopyStore.prototype, 'save');
    smtp.mockResolvedValueOnce(sentOk());
    await sendWorkspaceEmail({ send: jest.fn() } as any, await senders.findByWorkspaceId(WS), params, mailboxes);
    expect(append).not.toHaveBeenCalled();
    append.mockRestore();
  });

  it('without the mailboxes, sends as before and notes nothing', async () => {
    const { senders, mailboxes } = setup();
    smtp.mockResolvedValueOnce(failed());
    const result = await sendWorkspaceEmail({ send: jest.fn() } as any, await senders.findByWorkspaceId(WS), params);
    expect(result.success).toBe(false);
    expect((await mailboxes.findById('mb-support'))!.lastSendError).toBeNull();
  });
});
