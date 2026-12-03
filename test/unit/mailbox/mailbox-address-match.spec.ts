import { DomainValidationError } from '../../../src/shared/domain/errors';
import { cleanAlias, cleanAliases } from '../../../src/shared/domain/mail-address';
import { Mailbox } from '../../../src/mailbox/domain/entities/mailbox';
import { MailboxType } from '../../../src/mailbox/domain/enums/mailbox-type.enum';
import { aliasSpecificity, inboxRivals, receivedAddress, recipientsTaken, sameInbox } from '../../../src/mailbox/domain/mailbox-address-match';
import { mailboxTakes, receivedAddressOf } from '../../../src/email-inbound/domain/services/route-inbound-email';
import { CreateImapMailbox } from '../../../src/mailbox/domain/services/mailbox-create-imap';
import { UpdateMailbox } from '../../../src/mailbox/domain/services/mailbox-update';
import { MockMailboxRepository } from '../../mocks/mock-mailbox.repository';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';

const WS = 'ws-1';
const inbox = { imapHost: 'mail.d.com', imapUser: 'helpdesk@d.com', imapFolder: 'INBOX' };
const owner = (address: string, aliases: string[], over: object = {}) => ({ address, addressMode: 'aliases', acceptedAddresses: aliases, ...inbox, ...over });

function mailbox(id: string, aliases: string[], over: Partial<ConstructorParameters<typeof Mailbox>[0]> = {}): Mailbox {
  return new Mailbox({
    id, address: `${id}@d.com`, workspaceId: WS, isActive: true, type: MailboxType.IMAP,
    imapHost: inbox.imapHost, imapPort: 993, imapUser: inbox.imapUser, imapPass: 'p', imapFolder: 'INBOX',
    addressMode: 'aliases', acceptedAddresses: aliases, ...over,
  });
}

describe('Wildcard aliases', () => {
  it('takes one * before the @ with the domain written, and an exact address as before', () => {
    for (const ok of ['a@d.com', 'helpdesk-*@d.com', '*-noc@d.com', '*@d.com']) expect(cleanAlias(` ${ok} `)).toBe(ok);
  });

  it.each(['a*b*@d.com', 'a@*.com', '*', '*@', 'helpdesk-*', '*@d'])('refuses %p, saying how to write one', (bad) => {
    expect(() => cleanAlias(bad)).toThrow(DomainValidationError);
    expect(() => cleanAliases([bad], 'x@d.com')).toThrow(DomainValidationError);
  });

  it('matches on its fixed parts, the * standing for any text (none too), case aside', () => {
    expect(aliasSpecificity('helpdesk-*@d.com', 'HELPDESK-mail.openhelpdesk.network@d.com')).toBe('helpdesk-@d.com'.length);
    expect(aliasSpecificity('helpdesk-*@d.com', 'helpdesk-@d.com')).not.toBeNull();
    expect(aliasSpecificity('helpdesk-*@d.com', 'help@d.com')).toBeNull();
    expect(aliasSpecificity('helpdesk-*@d.com', 'support-team-vpn@d.com')).toBeNull();
    expect(aliasSpecificity('*@d.com', 'x@other.com')).toBeNull();
    expect(aliasSpecificity('*@d.com', 'x@sub.d.com')).toBeNull();
    expect(aliasSpecificity('a*a@d.com', 'a@d.com')).toBeNull();
  });

  it('takes an email to an address only a wildcard matches, and only in aliases mode', () => {
    expect(mailboxTakes(owner('helpdesk@d.com', ['helpdesk-*@d.com']), ['helpdesk-vpn@d.com'])).toBe(true);
    expect(mailboxTakes(owner('helpdesk@d.com', ['helpdesk-*@d.com'], { addressMode: 'address' }), ['helpdesk-vpn@d.com'])).toBe(false);
  });
});

describe('Two mailboxes reading the same inbox', () => {
  const helpdesk = owner('helpdesk@d.com', ['*@d.com']);
  const abuse = owner('abuse@d.com', [], { addressMode: 'address' });
  const noc = owner('noc@d.com', ['helpdesk-*@d.com']);

  it('gives an exact address to its mailbox over a wildcard', () => {
    expect(mailboxTakes(helpdesk, ['abuse@d.com'], [abuse])).toBe(false);
    expect(mailboxTakes(abuse, ['abuse@d.com'], [helpdesk])).toBe(true);
  });

  it('gives an address to the longer wildcard', () => {
    expect(mailboxTakes(helpdesk, ['helpdesk-x@d.com'], [noc])).toBe(false);
    expect(mailboxTakes(noc, ['helpdesk-x@d.com'], [helpdesk])).toBe(true);
    expect(mailboxTakes(helpdesk, ['other@d.com'], [noc])).toBe(true);
  });

  it('lets both take it on a tie, rather than lose it', () => {
    const twin = owner('twin@d.com', ['*@d.com']);
    expect(mailboxTakes(helpdesk, ['x@d.com'], [twin])).toBe(true);
    expect(mailboxTakes(twin, ['x@d.com'], [helpdesk])).toBe(true);
  });

  it('takes the recipients it wins of an email sent to several, and is received on the closest one', () => {
    expect(recipientsTaken(helpdesk, ['abuse@d.com', 'x@d.com'], [abuse])).toEqual(['x@d.com']);
    expect(receivedAddress(helpdesk, ['abuse@d.com', 'x@d.com'], [abuse])).toBe('x@d.com');
    expect(receivedAddressOf(owner('helpdesk@d.com', ['*@d.com', 'sales@d.com']), ['x@d.com', 'SALES@d.com'])).toBe('sales@d.com');
  });

  it('counts as rivals only the active mailboxes of the workspace on the same server, user and folder', () => {
    const me = mailbox('me', ['*@d.com']);
    const all = [
      me,
      mailbox('same', []),
      mailbox('paused', [], { isActive: false }),
      mailbox('other-user', [], { imapUser: 'abuse@d.com' }),
      mailbox('other-folder', [], { imapFolder: 'Support' }),
      mailbox('inbox-lower', [], { imapFolder: 'inbox' }),
      mailbox('other-ws', [], { workspaceId: 'ws-2' }),
    ];
    expect(inboxRivals(me, all).map((m) => m.getId())).toEqual(['same', 'inbox-lower']);
    expect(sameInbox(inbox, { ...inbox, imapHost: ' MAIL.D.COM ' })).toBe(true);
  });
});

describe('The same wildcard on two mailboxes of one inbox', () => {
  const base = { workspaceId: WS, address: 'new@d.com', addressMode: 'aliases', imapHost: inbox.imapHost, imapPort: 993, imapUser: inbox.imapUser, imapPass: 'p' };

  it('is refused when creating, and allowed on another inbox', async () => {
    const repository = new MockMailboxRepository();
    repository.seed(mailbox('helpdesk', ['*@d.com']));
    const create = new CreateImapMailbox(new FakeIdGenerator(), repository);
    await expect(create.execute({ ...base, acceptedAddresses: ['*@D.com'] })).rejects.toThrow('already used by helpdesk@d.com');
    await expect(create.execute({ ...base, imapUser: 'new@d.com', acceptedAddresses: ['*@d.com'] })).resolves.toBeDefined();
  });

  it('is refused when editing, also when moving to that inbox, and changes nothing', async () => {
    const repository = new MockMailboxRepository();
    repository.seed(mailbox('helpdesk', ['*@d.com']));
    repository.seed(mailbox('noc', ['*@d.com'], { imapUser: 'noc@d.com' }));
    const update = new UpdateMailbox(repository);
    await expect(update.execute({ id: 'noc', workspaceId: WS, imapUser: inbox.imapUser, imapPass: 'p2' })).rejects.toThrow(DomainValidationError);
    expect((await repository.findById('noc'))!.imapUser).toBe('noc@d.com');
    await expect(update.execute({ id: 'noc', workspaceId: WS, acceptedAddresses: ['helpdesk-*@d.com'], imapUser: inbox.imapUser, imapPass: 'p2' })).resolves.toBeDefined();
  });
});
