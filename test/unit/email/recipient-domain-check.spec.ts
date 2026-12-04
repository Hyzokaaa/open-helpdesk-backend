jest.mock('../../../src/email/domain/workspace-email-send', () => ({
  sendViaWorkspaceSmtp: jest.fn(),
}));

import { sendViaWorkspaceSmtp } from '../../../src/email/domain/workspace-email-send';
import { FindUndeliverableRecipients, MailDomainLookup, domainOf } from '../../../src/email/domain/services/recipient-undeliverable-find';
import { sendToDeliverable } from '../../../src/email/domain/send-to-deliverable';
import { RecipientCheckingEmailService } from '../../../src/email/infrastructure/recipient-checking-email.service';
import { SendTicketEmail } from '../../../src/email/domain/services/ticket-email-send';
import { Mailbox } from '../../../src/mailbox/domain/entities/mailbox';
import { MailboxSendMode } from '../../../src/mailbox/domain/enums/mailbox-send-mode.enum';
import { MailboxType } from '../../../src/mailbox/domain/enums/mailbox-type.enum';
import { MockMailboxRepository } from '../../mocks/mock-mailbox.repository';
import { RecipientCheck } from '../../../src/email/domain/email.service';

const smtp = sendViaWorkspaceSmtp as jest.Mock;

/** DNS as the test says: true receives mail, false cannot, null does not answer */
class FakeLookup implements MailDomainLookup {
  asked: string[] = [];
  constructor(private readonly answers: Record<string, boolean | null>) {}
  async canReceiveMail(domain: string) {
    this.asked.push(domain);
    return domain in this.answers ? this.answers[domain] : true;
  }
}
const checkWith = (answers: Record<string, boolean | null>): RecipientCheck => {
  const find = new FindUndeliverableRecipients(new FakeLookup(answers));
  return { undeliverable: (addresses) => find.execute(addresses) };
};

beforeEach(() => smtp.mockReset());

describe('Which recipients cannot receive email', () => {
  it('leaves out only those whose domain says it cannot, asking each domain once', async () => {
    const lookup = new FakeLookup({ 'made-up.example': false });
    const result = await new FindUndeliverableRecipients(lookup).execute(['a@made-up.example', 'Bea <b@MADE-UP.example>', 'c@real.example']);
    expect(result).toEqual(['a@made-up.example', 'Bea <b@MADE-UP.example>']);
    expect(lookup.asked).toEqual(['made-up.example', 'real.example']);
  });

  it('keeps a recipient when DNS gives no answer, and one without a domain', async () => {
    const result = await new FindUndeliverableRecipients(new FakeLookup({ 'slow.example': null })).execute(['a@slow.example', 'postmaster']);
    expect(result).toEqual([]);
  });

  it('reads the domain of an address written in any of its forms', () => {
    expect(domainOf('ana@Example.ORG')).toBe('example.org');
    expect(domainOf('"Ana" <ana@example.org.>')).toBe('example.org');
    expect(domainOf('no-domain')).toBeNull();
    expect(domainOf('@example.org')).toBeNull();
  });
});

describe('Sending only to recipients that can receive email', () => {
  const params = { to: ['a@made-up.example', 'c@real.example'], subject: 's', html: '<p>x</p>' };

  it('sends to the others and names who was left out', async () => {
    const send = jest.fn(async () => ({ success: true }));
    const result = await sendToDeliverable(checkWith({ 'made-up.example': false }), params, send);
    expect(send).toHaveBeenCalledWith({ ...params, to: ['c@real.example'] });
    expect(result).toEqual({ success: true, undeliverable: ['a@made-up.example'] });
  });

  it('sends nothing when nobody can receive it, keeping a single address as it came', async () => {
    const send = jest.fn(async () => ({ success: true }));
    const result = await sendToDeliverable(checkWith({ 'made-up.example': false }), { ...params, to: 'a@made-up.example' }, send);
    expect(send).not.toHaveBeenCalled();
    expect(result).toEqual({ success: false, undeliverable: ['a@made-up.example'] });
  });

  it('sends to everyone without a check (turned off)', async () => {
    const send = jest.fn(async () => ({ success: true }));
    await sendToDeliverable(undefined, params, send);
    expect(send).toHaveBeenCalledWith(params);
  });

  it('checks every email of the installation service, whatever the provider', async () => {
    const inner = { send: jest.fn(async () => ({ success: true })) };
    const service = new RecipientCheckingEmailService(inner, checkWith({ 'made-up.example': false }));
    expect(await service.send({ ...params, to: 'a@made-up.example' })).toEqual({ success: false, undeliverable: ['a@made-up.example'] });
    expect(inner.send).not.toHaveBeenCalled();
  });
});

describe('Ticket emails through a mailbox or workspace server', () => {
  const own = new Mailbox({
    id: 'mb', address: 'abuse@itss.example', workspaceId: 'ws', isActive: true, type: MailboxType.IMAP,
    imapHost: 'mail.itss.example', imapPort: 993, imapUser: 'abuse@itss.example', imapPass: 'p',
    sendMode: MailboxSendMode.OWN_SMTP, smtpHost: 'mail.itss.example', smtpPort: 465,
  });

  it('apply the installation check, and a send left with nobody is not a failure of the mailbox', async () => {
    const repo = new MockMailboxRepository();
    repo.seed(own);
    const global = { send: jest.fn(), recipientCheck: checkWith({ 'made-up.example': false }) };
    const service = new SendTicketEmail(global as any, repo, { findByWorkspaceId: async () => null } as any);
    const sender = await service.resolve('ws', 'mb');

    const result = await service.send(sender, { to: 'phisher@made-up.example', subject: 'Re: x', html: '<p>x</p>' });
    expect(result).toMatchObject({ success: false, undeliverable: ['phisher@made-up.example'], via: 'mailbox', mailboxId: 'mb' });
    expect(smtp).not.toHaveBeenCalled();
    expect((await repo.findById('mb'))!.lastSendError).toBeNull();
  });
});
