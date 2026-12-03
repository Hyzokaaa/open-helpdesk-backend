import { DomainValidationError } from '../../../src/shared/domain/errors';
import { PasswordRequiredError } from '../../../src/shared/domain/stored-password';
import { Mailbox } from '../../../src/mailbox/domain/entities/mailbox';
import { MailboxType } from '../../../src/mailbox/domain/enums/mailbox-type.enum';
import { MailboxSendMode } from '../../../src/mailbox/domain/enums/mailbox-send-mode.enum';
import { applyMailboxSending } from '../../../src/mailbox/domain/mailbox-sending';
import { UpdateMailbox } from '../../../src/mailbox/domain/services/mailbox-update';
import { CreateImapMailbox } from '../../../src/mailbox/domain/services/mailbox-create-imap';
import { MockMailboxRepository } from '../../mocks/mock-mailbox.repository';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';

const WS = 'ws-1';

function mailbox(extra: Partial<ConstructorParameters<typeof Mailbox>[0]> = {}): Mailbox {
  return new Mailbox({
    id: 'mb', address: 'abuse@example.com', workspaceId: WS, isActive: true, type: MailboxType.IMAP,
    imapHost: 'imap.example.com', imapPort: 993, imapUser: 'u', imapPass: 'imap-secret', ...extra,
  });
}

const withSmtp = (extra: Partial<ConstructorParameters<typeof Mailbox>[0]> = {}) => mailbox({
  sendMode: MailboxSendMode.OWN_SMTP, smtpHost: 'smtp.example.com', smtpPort: 587, smtpUser: null, smtpPass: 'smtp-secret', ...extra,
});

describe('applyMailboxSending: a mailbox that sends as the workspace', () => {
  it('needs no SMTP settings at all', () => {
    const m = mailbox();
    expect(() => applyMailboxSending(m, { sendMode: MailboxSendMode.WORKSPACE })).not.toThrow();
    expect(m.sendMode).toBe(MailboxSendMode.WORKSPACE);
    expect(m.smtpHost).toBeNull();
    expect(m.smtpPort).toBeNull();
  });

  it('is created with nothing said about sending', async () => {
    const created = await new CreateImapMailbox(new FakeIdGenerator(), new MockMailboxRepository()).execute({
      workspaceId: WS, address: 'abuse@example.com', imapHost: 'imap.example.com', imapPort: 993, imapUser: 'u', imapPass: 'p',
    });
    expect(created.sendMode).toBe(MailboxSendMode.WORKSPACE);
    expect(created.smtpHost).toBeNull();
  });
});

describe('applyMailboxSending: its own server', () => {
  it('needs the host', () => {
    expect(() => applyMailboxSending(mailbox(), { sendMode: MailboxSendMode.OWN_SMTP, smtpPort: 587, smtpPass: 's' }))
      .toThrow('Sending with its own server needs the SMTP host and port');
  });

  it('needs the port', () => {
    expect(() => applyMailboxSending(mailbox(), { sendMode: MailboxSendMode.OWN_SMTP, smtpHost: 'smtp.example.com', smtpPass: 's' }))
      .toThrow('Sending with its own server needs the SMTP host and port');
  });

  it('needs a password on another server than IMAP', () => {
    expect(() => applyMailboxSending(mailbox(), { sendMode: MailboxSendMode.OWN_SMTP, smtpHost: 'smtp.example.com', smtpPort: 587 }))
      .toThrow('Type the SMTP password: the IMAP password is only used when SMTP is on the same server');
  });

  it('takes the IMAP password on the same server (case and spaces aside)', () => {
    const m = mailbox();
    applyMailboxSending(m, { sendMode: MailboxSendMode.OWN_SMTP, smtpHost: ' IMAP.example.com ', smtpPort: 465 });
    expect(m.smtpHost).toBe('IMAP.example.com');
    expect(m.smtpPass).toBeNull();
    expect(m.reusesImapPassword()).toBe(true);
  });

  it('refuses an unknown way of sending', () => {
    expect(() => applyMailboxSending(mailbox(), { sendMode: 'fax' })).toThrow(DomainValidationError);
  });
});

describe('A saved SMTP password stays with its own server and user', () => {
  it('does not follow a new host', () => {
    expect(() => applyMailboxSending(withSmtp(), { smtpHost: 'smtp.attacker.example' })).toThrow(PasswordRequiredError);
  });

  it('does not follow a new user', () => {
    expect(() => applyMailboxSending(withSmtp(), { smtpUser: 'someone' })).toThrow(PasswordRequiredError);
  });

  it('stays when host and user are sent unchanged, the user empty on both sides', () => {
    const m = withSmtp();
    expect(() => applyMailboxSending(m, { sendMode: MailboxSendMode.OWN_SMTP, smtpHost: 'smtp.example.com', smtpPort: 587, smtpUser: '' })).not.toThrow();
    expect(m.smtpPass).toBe('smtp-secret');
  });

  it('stays when neither is sent', () => {
    const m = withSmtp();
    applyMailboxSending(m, { fromName: ' Abuse desk ' });
    expect(m.smtpPass).toBe('smtp-secret');
    expect(m.fromName).toBe('Abuse desk');
  });

  it('goes with a new host when a new password is typed', () => {
    const m = withSmtp();
    applyMailboxSending(m, { smtpHost: 'smtp.other.example', smtpPass: 'new-secret' });
    expect(m.smtpHost).toBe('smtp.other.example');
    expect(m.smtpPass).toBe('new-secret');
  });

  it('through an edit: a new host is refused and nothing changes', async () => {
    const repository = new MockMailboxRepository();
    repository.seed(withSmtp());
    await expect(new UpdateMailbox(repository).execute({ id: 'mb', workspaceId: WS, smtpHost: 'smtp.attacker.example' })).rejects.toThrow(PasswordRequiredError);
    const saved = (await repository.findById('mb'))!;
    expect(saved.smtpHost).toBe('smtp.example.com');
    expect(saved.smtpPass).toBe('smtp-secret');
  });

  it('through an edit: a mailbox that sends nothing goes back to the workspace, without SMTP', async () => {
    const repository = new MockMailboxRepository();
    repository.seed(withSmtp());
    const updated = await new UpdateMailbox(repository).execute({ id: 'mb', workspaceId: WS, sendMode: MailboxSendMode.WORKSPACE, customerNotices: { muted: 'all' } });
    expect(updated.sendMode).toBe(MailboxSendMode.WORKSPACE);
    expect(updated.customerNotices).toEqual({ muted: 'all' });
  });
});
