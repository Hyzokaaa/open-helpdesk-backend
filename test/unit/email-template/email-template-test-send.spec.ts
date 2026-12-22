jest.mock('../../../src/email/domain/workspace-email-send', () => ({
  sendViaWorkspaceSmtp: jest.fn(async () => ({ success: true })),
}));

import { sendViaWorkspaceSmtp } from '../../../src/email/domain/workspace-email-send';
import { SendEmailTemplateTest } from '../../../src/email-template/domain/services/email-template-test-send';
import { Mailbox } from '../../../src/mailbox/domain/entities/mailbox';
import { MailboxSendMode } from '../../../src/mailbox/domain/enums/mailbox-send-mode.enum';
import { MailboxType } from '../../../src/mailbox/domain/enums/mailbox-type.enum';
import { WorkspaceEmailSender } from '../../../src/workspace/domain/entities/workspace-email-sender';
import { MockMailboxRepository } from '../../mocks/mock-mailbox.repository';

const smtp = sendViaWorkspaceSmtp as jest.Mock;
const ownMailbox = new Mailbox({
  id: 'mb', address: 'abuse@itss.example', workspaceId: 'ws', isActive: true, type: MailboxType.IMAP,
  imapHost: 'mail.itss.example', imapPort: 993, imapUser: 'abuse@itss.example', imapPass: 'x',
  sendMode: MailboxSendMode.OWN_SMTP, smtpHost: 'mail.itss.example', smtpPort: 587, fromName: 'Abuse desk',
});
const workspaceSender = new WorkspaceEmailSender({
  id: 's1', workspaceId: 'ws', smtpHost: 'relay.itss.example', smtpPort: 587, smtpUser: 'helpdesk', smtpPass: 'y', smtpFrom: 'support@itss.example', fromName: 'ITSS Support',
});
const params = { to: 'me@itss.example', subject: 'Test', html: '<p>x</p>' };

function setup(sender: WorkspaceEmailSender | null) {
  const repo = new MockMailboxRepository();
  repo.seed(ownMailbox);
  const global = { send: jest.fn(async () => ({ success: true })) };
  const service = new SendEmailTemplateTest(global as any, repo, { findByWorkspaceId: async () => sender } as any);
  return { service, global, repo };
}

beforeEach(() => smtp.mockClear());

describe('The test of an email template', () => {
  it('goes out through the workspace sender, not the installation, when the workspace has one', async () => {
    const { service, global } = setup(workspaceSender);
    const outcome = await service.execute({ workspaceId: 'ws', mailboxId: null, params });
    expect(outcome).toMatchObject({ result: { success: true }, server: 'workspace-sender', host: 'relay.itss.example', from: 'ITSS Support <support@itss.example>' });
    expect(global.send).not.toHaveBeenCalled();
    expect(smtp.mock.calls[0][0]).toMatchObject({ host: 'relay.itss.example', from: 'ITSS Support <support@itss.example>' });
  });

  it('goes out as the address whose own texts are tested, when it sends on its own', async () => {
    const { service, global } = setup(workspaceSender);
    const outcome = await service.execute({ workspaceId: 'ws', mailboxId: 'mb', params });
    expect(outcome).toMatchObject({ server: 'address', host: 'mail.itss.example', from: 'Abuse desk <abuse@itss.example>' });
    expect(global.send).not.toHaveBeenCalled();
    expect(smtp.mock.calls[0][0]).toMatchObject({ host: 'mail.itss.example', from: 'Abuse desk <abuse@itss.example>' });
  });

  it('leaves no trace on the mailbox: neither a send error nor a cleared one', async () => {
    const { service } = setup(workspaceSender);
    ownMailbox.lastSendError = 'from a real email';
    smtp.mockResolvedValueOnce({ success: false, error: 'refused' });
    const { result } = await service.execute({ workspaceId: 'ws', mailboxId: 'mb', params });
    expect(result).toMatchObject({ success: false, error: 'refused' });
    expect(ownMailbox.lastSendError).toBe('from a real email');
    smtp.mockResolvedValueOnce({ success: true });
    await service.execute({ workspaceId: 'ws', mailboxId: 'mb', params });
    expect(ownMailbox.lastSendError).toBe('from a real email');
    ownMailbox.lastSendError = null;
  });

  it('sends nothing for an address that cannot send, and names no server', async () => {
    const { service, global, repo } = setup(null);
    repo.seed(new Mailbox({ id: 'mb3', address: 'sales@itss.example', workspaceId: 'ws', isActive: true, type: MailboxType.IMAP, imapHost: 'mail.itss.example', imapPort: 993, imapUser: 'sales', imapPass: 'x' }));
    const outcome = await service.execute({ workspaceId: 'ws', mailboxId: 'mb3', params });
    expect(outcome).toMatchObject({ result: { success: false, cannotSend: 'no-workspace-sender' }, server: null });
    expect(global.send).not.toHaveBeenCalled();
    expect(smtp).not.toHaveBeenCalled();
  });

  it('falls to the installation only when the workspace has no sender', async () => {
    const { service, global } = setup(null);
    const outcome = await service.execute({ workspaceId: 'ws', mailboxId: null, params });
    expect(outcome).toMatchObject({ server: 'installation', host: null, from: null });
    expect(global.send).toHaveBeenCalledWith(params);
    expect(smtp).not.toHaveBeenCalled();
  });
});
