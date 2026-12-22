jest.mock('../../../src/email/domain/workspace-email-send', () => ({
  sendViaWorkspaceSmtp: jest.fn(),
}));

import { sendViaWorkspaceSmtp } from '../../../src/email/domain/workspace-email-send';
import { SendTicketEmail } from '../../../src/email/domain/services/ticket-email-send';
import { Mailbox } from '../../../src/mailbox/domain/entities/mailbox';
import { MailboxSendMode } from '../../../src/mailbox/domain/enums/mailbox-send-mode.enum';
import { MailboxType } from '../../../src/mailbox/domain/enums/mailbox-type.enum';
import { UpdateMailbox } from '../../../src/mailbox/domain/services/mailbox-update';
import { WorkspaceEmailSender } from '../../../src/workspace/domain/entities/workspace-email-sender';
import { DomainValidationError } from '../../../src/shared/domain/errors';
import { MockMailboxRepository } from '../../mocks/mock-mailbox.repository';

const smtp = sendViaWorkspaceSmtp as jest.Mock;

const mailbox = (extra: Partial<ConstructorParameters<typeof Mailbox>[0]> = {}) => new Mailbox({
  id: 'mb-abuse', address: 'abuse@itss.example', workspaceId: 'ws', isActive: true, type: MailboxType.IMAP,
  imapHost: 'mail.itss.example', imapPort: 993, imapUser: 'abuse@itss.example', imapPass: 'imap-secret', ...extra,
});
const workspaceSender = new WorkspaceEmailSender({
  id: 's1', workspaceId: 'ws', smtpHost: 'relay.itss.example', smtpPort: 587, smtpUser: 'helpdesk', smtpPass: 'relay-secret', smtpFrom: 'support@itss.example', fromName: 'ITSS Support',
});

function setup(mailboxes: Mailbox[], sender: WorkspaceEmailSender | null = workspaceSender) {
  const repo = new MockMailboxRepository();
  for (const m of mailboxes) repo.seed(m);
  const global = { send: jest.fn(async () => ({ success: true })) };
  const service = new SendTicketEmail(global as any, repo, { findByWorkspaceId: async () => sender } as any);
  return { service, global, repo };
}
const params = { to: ['customer@example.com'], subject: 'Re: abuse', html: '<p>x</p>' };

beforeEach(() => smtp.mockReset());

describe('Who a ticket email goes out as', () => {
  it('sends as the mailbox with its own server, from its address and name, with the IMAP password on the same server', async () => {
    const own = mailbox({ sendMode: MailboxSendMode.OWN_SMTP, smtpHost: 'MAIL.itss.example', smtpPort: 465, fromName: 'Abuse desk' });
    const { service } = setup([own]);
    const sender = await service.resolve('ws', 'mb-abuse');
    expect(sender.via).toBe('mailbox');
    expect(sender.config).toMatchObject({ host: 'MAIL.itss.example', port: 465, secure: true, user: 'abuse@itss.example', pass: 'imap-secret', from: 'Abuse desk <abuse@itss.example>' });
  });

  it('never lends the IMAP password to another server', () => {
    const elsewhere = mailbox({ sendMode: MailboxSendMode.OWN_SMTP, smtpHost: 'smtp.attacker.example', smtpPort: 587 });
    expect(elsewhere.reusesImapPassword()).toBe(false);
    expect(elsewhere.smtpConfig()?.pass).toBe('');
  });

  it('replies as the workspace sender when the mailbox only receives', async () => {
    const sender = await setup([mailbox()]).service.resolve('ws', 'mb-abuse');
    expect(sender).toMatchObject({ via: 'workspace', config: { host: 'relay.itss.example', from: 'ITSS Support <support@itss.example>' } });
    expect(sender.cannotSend).toBeUndefined();
  });

  it('falls back to the workspace, then the installation, only for tickets without a mailbox of the workspace', async () => {
    expect((await setup([mailbox({ sendMode: MailboxSendMode.OWN_SMTP, smtpHost: 'mail.itss.example', smtpPort: 465, workspaceId: 'other' })]).service.resolve('ws', 'mb-abuse')).via).toBe('workspace');
    expect((await setup([]).service.resolve('ws', 'deleted')).via).toBe('workspace');
    expect((await setup([], null).service.resolve('ws', null)).via).toBe('global');
  });

  it('never gives a mailbox the installation: replying as a workspace sender that does not exist sends nothing, and says why', async () => {
    const { service, global } = setup([mailbox()], null);
    const sender = await service.resolve('ws', 'mb-abuse');
    expect(sender).toMatchObject({ via: 'mailbox', config: null, cannotSend: 'no-workspace-sender' });
    expect(await service.send(sender, params)).toMatchObject({ success: false, cannotSend: 'no-workspace-sender', mailboxId: 'mb-abuse' });
    expect(global.send).not.toHaveBeenCalled();
    expect(smtp).not.toHaveBeenCalled();
  });

  it('sends nothing either when its own server is not complete, even with a workspace sender', async () => {
    const { service, global } = setup([mailbox({ sendMode: MailboxSendMode.OWN_SMTP })]);
    const sender = await service.resolve('ws', 'mb-abuse');
    expect(sender.cannotSend).toBe('mailbox-sending-incomplete');
    expect(await service.send(sender, params)).toMatchObject({ success: false, cannotSend: 'mailbox-sending-incomplete' });
    expect(global.send).not.toHaveBeenCalled();
    expect(smtp).not.toHaveBeenCalled();
  });

  it('turns away the way of sending that is gone, with a clear reason', async () => {
    const repo = new MockMailboxRepository();
    repo.seed(mailbox());
    await expect(new UpdateMailbox(repo).execute({ id: 'mb-abuse', workspaceId: 'ws', sendMode: 'workspace-as-address' })).rejects.toThrow(/no longer exists/);
  });

  it('does not swap a failing mailbox for another sender, and records the failure on it until a send works', async () => {
    const own = mailbox({ sendMode: MailboxSendMode.OWN_SMTP, smtpHost: 'mail.itss.example', smtpPort: 465 });
    const { service, global, repo } = setup([own]);
    const sender = await service.resolve('ws', 'mb-abuse');

    smtp.mockResolvedValueOnce({ success: false, error: 'Authentication failed' });
    const failed = await service.send(sender, params);
    expect(failed).toMatchObject({ success: false, via: 'mailbox', mailboxId: 'mb-abuse' });
    expect(global.send).not.toHaveBeenCalled();
    expect((await repo.findById('mb-abuse'))!.lastSendError).toBe('Authentication failed');

    smtp.mockResolvedValueOnce({ success: true });
    await service.send(sender, params);
    expect((await repo.findById('mb-abuse'))!.lastSendError).toBeNull();
    expect(smtp.mock.calls[1][1].from).toBe('abuse@itss.example');
  });
});

describe('Notices to the agents of a ticket', () => {
  it('go out as the workspace sender, not as the mailbox the ticket came through', async () => {
    const own = mailbox({ sendMode: MailboxSendMode.OWN_SMTP, smtpHost: 'mail.itss.example', smtpPort: 465 });
    const { service, global } = setup([own]);
    smtp.mockResolvedValueOnce({ success: true });
    const result = await service.send(await service.resolve('ws', 'mb-abuse'), params, { toTeam: true });
    expect(result).toMatchObject({ success: true, via: 'workspace' });
    expect(smtp.mock.calls[0][0]).toMatchObject({ host: 'relay.itss.example', from: 'ITSS Support <support@itss.example>' });
    expect(global.send).not.toHaveBeenCalled();
  });

  it('go out through the installation when the workspace has no sender, even if the mailbox cannot send', async () => {
    const { service, global } = setup([mailbox()], null);
    const sender = await service.resolve('ws', 'mb-abuse');
    expect(sender.cannotSend).toBe('no-workspace-sender');
    expect(await service.send(sender, params, { toTeam: true })).toMatchObject({ success: true, via: 'global' });
    expect(global.send).toHaveBeenCalledWith(params);
    expect(smtp).not.toHaveBeenCalled();
  });
});

describe('Saving how a mailbox sends', () => {
  const update = (m: Mailbox, props: Record<string, unknown>) => {
    const repo = new MockMailboxRepository();
    repo.seed(m);
    return new UpdateMailbox(repo).execute({ id: m.getId(), workspaceId: 'ws', ...props });
  };

  it('takes its own server on the IMAP server without a password', async () => {
    const saved = await update(mailbox(), { sendMode: 'own-smtp', smtpHost: 'mail.itss.example', smtpPort: 465, fromName: ' Abuse desk ' });
    expect(saved.sendMode).toBe(MailboxSendMode.OWN_SMTP);
    expect(saved.fromName).toBe('Abuse desk');
  });

  it('needs the password for another server, and host and port always', async () => {
    await expect(update(mailbox(), { sendMode: 'own-smtp', smtpHost: 'smtp.other.example', smtpPort: 587 })).rejects.toThrow(DomainValidationError);
    await expect(update(mailbox(), { sendMode: 'own-smtp' })).rejects.toThrow(DomainValidationError);
    await expect(update(mailbox(), { sendMode: 'carrier-pigeon' })).rejects.toThrow(DomainValidationError);
    const typed = await update(mailbox(), { sendMode: 'own-smtp', smtpHost: 'smtp.other.example', smtpPort: 587, smtpPass: 'typed' });
    expect(typed.smtpPass).toBe('typed');
  });

  it('never keeps a saved SMTP password when the server or account changes', async () => {
    const withPass = mailbox({ sendMode: MailboxSendMode.OWN_SMTP, smtpHost: 'smtp.other.example', smtpPort: 587, smtpUser: 'abuse', smtpPass: 'saved' });
    await expect(update(withPass, { smtpHost: 'smtp.attacker.example' })).rejects.toThrow(DomainValidationError);
    await expect(update(withPass, { fromName: 'Abuse desk' })).resolves.toBeDefined();
  });
});

describe('Replying from the alias the customer wrote to', () => {
  const withAliases = (extra: Partial<ConstructorParameters<typeof Mailbox>[0]> = {}) => mailbox({
    sendMode: MailboxSendMode.OWN_SMTP, smtpHost: 'mail.itss.example', smtpPort: 465, fromName: 'Abuse desk',
    addressMode: 'aliases', acceptedAddresses: ['Abuse-Reports@itss.example'], ...extra,
  });

  it('sends from the alias the ticket came in through, with the name shown', async () => {
    const sender = await setup([withAliases()]).service.resolve('ws', 'mb-abuse', 'abuse-reports@itss.example');
    expect(sender.config?.from).toBe('Abuse desk <Abuse-Reports@itss.example>');
  });

  it('keeps its own address when the setting is off, the address is not one of its aliases, or it takes no aliases', async () => {
    expect((await setup([withAliases({ replyFromAlias: false })]).service.resolve('ws', 'mb-abuse', 'abuse-reports@itss.example')).config?.from).toBe('Abuse desk <abuse@itss.example>');
    expect((await setup([withAliases()]).service.resolve('ws', 'mb-abuse', 'someone-else@itss.example')).config?.from).toBe('Abuse desk <abuse@itss.example>');
    expect((await setup([withAliases({ addressMode: 'address' })]).service.resolve('ws', 'mb-abuse', 'abuse-reports@itss.example')).config?.from).toBe('Abuse desk <abuse@itss.example>');
  });
});

describe('Sending as another address', () => {
  it('sends as that address, with the name, never from an alias, and keeps its own server', async () => {
    const other = mailbox({ sendMode: MailboxSendMode.OWN_SMTP, smtpHost: 'mail.itss.example', smtpPort: 465, fromName: 'ITSS', fromAddress: 'noreply@itss.example', addressMode: 'aliases', acceptedAddresses: ['abuse-reports@itss.example'] });
    const sender = await setup([other]).service.resolve('ws', 'mb-abuse', 'abuse-reports@itss.example');
    expect(sender.config).toMatchObject({ host: 'mail.itss.example', from: 'ITSS <noreply@itss.example>' });
  });

  it('saves it cleaned, and as its own when empty or its own address', async () => {
    const repo = new MockMailboxRepository();
    repo.seed(mailbox({ sendMode: MailboxSendMode.OWN_SMTP, smtpHost: 'mail.itss.example', smtpPort: 465 }));
    const update = (fromAddress: string | null) => new UpdateMailbox(repo).execute({ id: 'mb-abuse', workspaceId: 'ws', fromAddress });
    expect((await update(' NoReply@ITSS.example ')).fromAddress).toBe('noreply@itss.example');
    expect((await update('ABUSE@itss.example')).fromAddress).toBeNull();
    expect((await update('')).fromAddress).toBeNull();
    await expect(update('Name <x@itss.example>')).rejects.toThrow(/not a valid email address/);
  });
});

describe('Which emails a mailbox takes', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { mailboxTakes, receivedAddressOf } = require('../../../src/email-inbound/domain/services/route-inbound-email');
  const box = { address: 'abuse@itss.example', addressMode: 'aliases', acceptedAddresses: ['abuse-reports@itss.example'] };

  it('takes an email sent to one of its aliases (it used to be turned away as an unknown address)', () => {
    expect(mailboxTakes(box, ['ABUSE-REPORTS@itss.example'])).toBe(true);
    expect(mailboxTakes({ ...box, addressMode: 'address' }, ['abuse-reports@itss.example'])).toBe(false);
    expect(mailboxTakes(box, ['other@itss.example'])).toBe(false);
  });

  it('remembers which of its addresses the email was sent to', () => {
    expect(receivedAddressOf(box, ['cc@x.example', 'abuse-reports@itss.example'])).toBe('abuse-reports@itss.example');
    expect(receivedAddressOf(box, ['abuse@itss.example', 'abuse-reports@itss.example'])).toBe('abuse@itss.example');
  });
});

describe('A paused mailbox', () => {
  it('still sends its tickets\' emails from its own address: pausing only stops reading', async () => {
    const paused = mailbox({ sendMode: MailboxSendMode.OWN_SMTP, smtpHost: 'mail.itss.example', smtpPort: 465, isActive: false });
    const sender = await setup([paused]).service.resolve('ws', 'mb-abuse');
    expect(sender.via).toBe('mailbox');
    expect(sender.config).toMatchObject({ host: 'mail.itss.example', from: 'abuse@itss.example' });
  });
});
