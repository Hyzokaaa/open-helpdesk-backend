import { DomainValidationError, EntityNotFoundError } from '../../../../src/shared/domain/errors';
import { Mailbox } from '../../../../src/mailbox/domain/entities/mailbox';
import { MailboxType } from '../../../../src/mailbox/domain/enums/mailbox-type.enum';
import { MailboxSendMode } from '../../../../src/mailbox/domain/enums/mailbox-send-mode.enum';
import { UpdateMailbox } from '../../../../src/mailbox/domain/services/mailbox-update';
import { DeleteMailbox } from '../../../../src/mailbox/domain/services/mailbox-delete';
import { WorkspaceEmailSender } from '../../../../src/workspace/domain/entities/workspace-email-sender';
import { SaveWorkspaceEmailSender } from '../../../../src/workspace/domain/services/workspace-email-sender-save';
import { MAILBOX_CANNOT_BE_WORKSPACE_SENDER, MAILBOX_IS_WORKSPACE_SENDER } from '../../../../src/workspace/domain/workspace-email-sender-mailbox';
import { sendWorkspaceEmail } from '../../../../src/email/domain/resolve-email-sender';
import { sendViaWorkspaceSmtp } from '../../../../src/email/domain/workspace-email-send';
import { MockMailboxRepository } from '../../../mocks/mock-mailbox.repository';
import { MockWorkspaceEmailSenderRepository } from '../../../mocks/mock-workspace-email-sender.repository';
import { FakeIdGenerator } from '../../../mocks/fake-id-generator';

jest.mock('../../../../src/email/domain/workspace-email-send', () => ({
  ...jest.requireActual('../../../../src/email/domain/workspace-email-send'),
  sendViaWorkspaceSmtp: jest.fn(async () => ({ success: true })),
}));
const smtp = sendViaWorkspaceSmtp as jest.Mock;

const WS = 'ws-1';

function mailbox(extra: Partial<ConstructorParameters<typeof Mailbox>[0]> = {}): Mailbox {
  return new Mailbox({
    id: 'mb-support', address: 'support@acme.example', workspaceId: WS, isActive: true, type: MailboxType.IMAP,
    imapHost: 'mail.acme.example', imapPort: 993, imapUser: 'support@acme.example', imapPass: 'imap-secret',
    sendMode: MailboxSendMode.OWN_SMTP, smtpHost: 'smtp.acme.example', smtpPort: 587, smtpUser: 'support@acme.example', smtpPass: 'smtp-secret',
    smtpEncryption: 'tls', fromName: 'Acme Support',
    ...extra,
  });
}

function setup(...mailboxes: Mailbox[]) {
  const mailboxRepository = new MockMailboxRepository();
  for (const m of mailboxes) mailboxRepository.seed(m);
  const senders = new MockWorkspaceEmailSenderRepository(mailboxRepository);
  const save = new SaveWorkspaceEmailSender(new FakeIdGenerator('sender'), senders, mailboxRepository);
  return { mailboxRepository, senders, save };
}

beforeEach(() => smtp.mockClear());

describe('The workspace sender linked to a mailbox', () => {
  it('sends with the mailbox settings as they are at each email: a new password counts at once', async () => {
    const support = mailbox();
    const { senders, save } = setup(support);
    await save.execute({ workspaceId: WS, mailboxId: support.getId() });

    expect((await senders.findByWorkspaceId(WS))!.getSmtpConfig()).toEqual({
      host: 'smtp.acme.example', port: 587, user: 'support@acme.example', pass: 'smtp-secret',
      from: 'Acme Support <support@acme.example>', secure: false, encryption: 'tls',
    });

    support.smtpPass = 'new-secret';
    support.smtpHost = 'smtp2.acme.example';
    const config = (await senders.findByWorkspaceId(WS))!.getSmtpConfig();
    expect(config.pass).toBe('new-secret');
    expect(config.host).toBe('smtp2.acme.example');
  });

  it('signs in with the receiving account when the mailbox does (same server, no SMTP password)', async () => {
    const support = mailbox({ smtpHost: 'mail.acme.example', smtpUser: null, smtpPass: null });
    const { senders, save } = setup(support);
    await save.execute({ workspaceId: WS, mailboxId: support.getId() });

    const config = (await senders.findByWorkspaceId(WS))!.getSmtpConfig();
    expect(config.user).toBe('support@acme.example');
    expect(config.pass).toBe('imap-secret');
  });

  it('is what notices to the team and invitations go out with', async () => {
    const support = mailbox();
    const { senders, save } = setup(support);
    await save.execute({ workspaceId: WS, mailboxId: support.getId() });
    const global = { send: jest.fn() };

    const result = await sendWorkspaceEmail(global as any, await senders.findByWorkspaceId(WS), { to: ['agent@acme.example'], subject: 's', html: 'h' });

    expect(result.via).toBe('workspace');
    expect(global.send).not.toHaveBeenCalled();
    expect(smtp).toHaveBeenCalledWith(expect.objectContaining({ host: 'smtp.acme.example', pass: 'smtp-secret' }), expect.objectContaining({ from: 'Acme Support <support@acme.example>' }));
  });

  it('keeps the server saved before, for going back to it', async () => {
    const support = mailbox();
    const { senders, save } = setup(support);
    await save.execute({ workspaceId: WS, smtpHost: 'relay.example', smtpPort: 587, smtpUser: 'relay', smtpPass: 'relay-secret', smtpFrom: 'no-reply@acme.example' });
    await save.execute({ workspaceId: WS, mailboxId: support.getId() });

    const sender = (await senders.findByWorkspaceId(WS))!;
    expect(sender.mailboxId).toBe(support.getId());
    expect(sender.smtpHost).toBe('relay.example');
    expect(sender.smtpPass).toBe('relay-secret');

    // Back to its own server: the link ends, the saved password still goes with the same server and user
    await save.execute({ workspaceId: WS, smtpHost: 'relay.example', smtpPort: 587, smtpUser: 'relay', smtpFrom: 'no-reply@acme.example' });
    const back = (await senders.findByWorkspaceId(WS))!;
    expect(back.mailboxId).toBeNull();
    expect(back.getSmtpConfig().host).toBe('relay.example');
    expect(back.getSmtpConfig().pass).toBe('relay-secret');
  });

  it('cannot be a mailbox of another workspace', async () => {
    const other = mailbox({ id: 'mb-other', workspaceId: 'ws-2' });
    const { save, senders } = setup(other);

    await expect(save.execute({ workspaceId: WS, mailboxId: other.getId() })).rejects.toThrow(EntityNotFoundError);
    expect(await senders.findByWorkspaceId(WS)).toBeNull();
  });

  it.each([MailboxSendMode.WORKSPACE, MailboxSendMode.WORKSPACE_AS_ADDRESS])('cannot be a mailbox that replies through the workspace sender (%s)', async (sendMode) => {
    const through = mailbox({ sendMode });
    const { save } = setup(through);

    const error = await save.execute({ workspaceId: WS, mailboxId: through.getId() }).then(() => null, (e: unknown) => e);
    expect(error).toBeInstanceOf(DomainValidationError);
    expect((error as DomainValidationError).code).toBe(MAILBOX_CANNOT_BE_WORKSPACE_SENDER);
  });

  it('falls back to the installation when the mailbox no longer sends for it and nothing else is saved', async () => {
    const support = mailbox();
    const { senders, save, mailboxRepository } = setup(support);
    await save.execute({ workspaceId: WS, mailboxId: support.getId() });
    // As if it went without DeleteMailbox (the database sets the link to null)
    await mailboxRepository.delete(support.getId());
    const global = { send: jest.fn(async () => ({ success: true })) };

    const sender = await senders.findByWorkspaceId(WS);
    expect(sender!.hasServer()).toBe(false);
    const result = await sendWorkspaceEmail(global as any, sender, { to: ['agent@acme.example'], subject: 's', html: 'h' });
    expect(result.via).toBe('global');
    expect(smtp).not.toHaveBeenCalled();
  });
});

describe('Changing how the linked mailbox sends', () => {
  it.each([MailboxSendMode.WORKSPACE, MailboxSendMode.WORKSPACE_AS_ADDRESS])('is refused while it is the workspace sender (%s)', async (sendMode) => {
    const support = mailbox();
    const { senders, save, mailboxRepository } = setup(support);
    await save.execute({ workspaceId: WS, mailboxId: support.getId() });

    await expect(new UpdateMailbox(mailboxRepository, senders).execute({ id: support.getId(), workspaceId: WS, sendMode })).rejects.toMatchObject({
      code: MAILBOX_IS_WORKSPACE_SENDER,
    });
    expect(support.sendMode).toBe(MailboxSendMode.OWN_SMTP);
  });

  it('is allowed for its own server, and for any other mailbox', async () => {
    const support = mailbox();
    const sales = mailbox({ id: 'mb-sales', address: 'sales@acme.example' });
    const { senders, save, mailboxRepository } = setup(support, sales);
    await save.execute({ workspaceId: WS, mailboxId: support.getId() });
    const update = new UpdateMailbox(mailboxRepository, senders);

    await expect(update.execute({ id: support.getId(), workspaceId: WS, smtpHost: 'smtp.acme.example', smtpPass: 'rotated' })).resolves.toBeDefined();
    await expect(update.execute({ id: sales.getId(), workspaceId: WS, sendMode: MailboxSendMode.WORKSPACE })).resolves.toMatchObject({ sendMode: MailboxSendMode.WORKSPACE });
    expect((await senders.findByWorkspaceId(WS))!.getSmtpConfig().pass).toBe('rotated');
  });

  it('pausing it does not touch the sender', async () => {
    const support = mailbox();
    const { senders, save, mailboxRepository } = setup(support);
    await save.execute({ workspaceId: WS, mailboxId: support.getId() });

    await new UpdateMailbox(mailboxRepository, senders).execute({ id: support.getId(), workspaceId: WS, isActive: false });

    const sender = (await senders.findByWorkspaceId(WS))!;
    expect(sender.mailboxId).toBe(support.getId());
    expect(sender.getSmtpConfig().host).toBe('smtp.acme.example');
  });
});

describe('Deleting the linked mailbox', () => {
  it('leaves the sender working with a copy of its server', async () => {
    const support = mailbox();
    const { senders, save, mailboxRepository } = setup(support);
    await save.execute({ workspaceId: WS, mailboxId: support.getId() });

    const result = await new DeleteMailbox(mailboxRepository, senders).execute(support.getId());

    expect(result.workspaceSenderCopied).toBe(true);
    expect(await mailboxRepository.findById(support.getId())).toBeNull();
    const sender = (await senders.findByWorkspaceId(WS))!;
    expect(sender.mailboxId).toBeNull();
    expect(sender.hasServer()).toBe(true);
    expect(sender.getSmtpConfig()).toEqual({
      host: 'smtp.acme.example', port: 587, user: 'support@acme.example', pass: 'smtp-secret',
      from: 'Acme Support <support@acme.example>', secure: false, encryption: 'tls',
    });
  });

  it('copies the receiving account when the mailbox signed in with it', async () => {
    const support = mailbox({ smtpHost: 'mail.acme.example', smtpUser: null, smtpPass: null });
    const { senders, save, mailboxRepository } = setup(support);
    await save.execute({ workspaceId: WS, mailboxId: support.getId() });

    await new DeleteMailbox(mailboxRepository, senders).execute(support.getId());

    const sender = (await senders.findByWorkspaceId(WS))!;
    expect(sender.smtpUser).toBe('support@acme.example');
    expect(sender.smtpPass).toBe('imap-secret');
  });

  it('leaves a sender linked to another mailbox, or with its own server, as it was', async () => {
    const support = mailbox();
    const sales = mailbox({ id: 'mb-sales', address: 'sales@acme.example' });
    const { senders, save, mailboxRepository } = setup(support, sales);
    await save.execute({ workspaceId: WS, mailboxId: support.getId() });

    const result = await new DeleteMailbox(mailboxRepository, senders).execute(sales.getId());

    expect(result.workspaceSenderCopied).toBe(false);
    expect((await senders.findByWorkspaceId(WS))!.mailboxId).toBe(support.getId());
  });
});

describe('A sender with a server of its own', () => {
  it('still sends with what is saved on it', () => {
    const sender = new WorkspaceEmailSender({
      id: 's', workspaceId: WS, smtpHost: 'relay.example', smtpPort: 465, smtpUser: 'relay', smtpPass: 'p', smtpFrom: 'no-reply@acme.example', fromName: 'Acme',
    });
    expect(sender.hasServer()).toBe(true);
    expect(sender.getSmtpConfig()).toMatchObject({ host: 'relay.example', secure: true, from: 'Acme <no-reply@acme.example>' });
  });

  it('needs a server, a valid port and a From address', async () => {
    const { save } = setup();
    await expect(save.execute({ workspaceId: WS, smtpHost: ' ', smtpPort: 587, smtpUser: 'u', smtpPass: 'p', smtpFrom: 'a@b.example' })).rejects.toThrow(DomainValidationError);
    await expect(save.execute({ workspaceId: WS, smtpHost: 'relay.example', smtpPort: 0, smtpUser: 'u', smtpPass: 'p', smtpFrom: 'a@b.example' })).rejects.toThrow(DomainValidationError);
    await expect(save.execute({ workspaceId: WS, smtpHost: 'relay.example', smtpPort: 587, smtpUser: 'u', smtpPass: 'p' })).rejects.toThrow(DomainValidationError);
  });
});
