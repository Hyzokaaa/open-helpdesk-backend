import { DomainValidationError } from '../../../src/shared/domain/errors';
import { cleanAliases, cleanMailAddress, ensureMailPort, isMailAddress } from '../../../src/shared/domain/mail-address';
import { Mailbox } from '../../../src/mailbox/domain/entities/mailbox';
import { MailboxType } from '../../../src/mailbox/domain/enums/mailbox-type.enum';
import { CreateImapMailbox } from '../../../src/mailbox/domain/services/mailbox-create-imap';
import { UpdateMailbox } from '../../../src/mailbox/domain/services/mailbox-update';
import { MockMailboxRepository } from '../../mocks/mock-mailbox.repository';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';

const WS = 'ws-1';

// The values the audit managed to save, none of which can ever receive an email
const NOT_ADDRESSES = ['not-an-address', '@', 'a@', 'audit bad@x y', 'a@b', 'a@@b.com', 'a@.com', 'a@b.', ''];

describe('Mail addresses and ports', () => {
  it.each(NOT_ADDRESSES)('does not take %p as an address', (value) => {
    expect(isMailAddress(value)).toBe(false);
    expect(() => cleanMailAddress(value)).toThrow(DomainValidationError);
  });

  it('takes ordinary addresses, trimmed', () => {
    expect(cleanMailAddress('  support@example.com ')).toBe('support@example.com');
    expect(isMailAddress('first.last+tag@mail.example.co.uk')).toBe(true);
  });

  it('cleans aliases: trimmed, repeats and the main address dropped, case aside', () => {
    expect(cleanAliases([' Sales@Example.com', 'sales@example.com', 'SUPPORT@example.com', 'help@example.com'], 'support@example.com'))
      .toEqual(['Sales@Example.com', 'help@example.com']);
  });

  it('refuses an alias that is not an address, naming it', () => {
    expect(() => cleanAliases(['ok@example.com', 'audit bad@x y'], 'support@example.com')).toThrow('The alias "audit bad@x y" is not a valid email address');
  });

  it.each([0, 65536, 99999, 1.5, NaN, 'abc', '993 ', null])('refuses the port %p', (port) => {
    expect(() => ensureMailPort(port)).toThrow(DomainValidationError);
  });

  it.each([1, 25, 465, 587, 993, 65535])('takes the port %p', (port) => {
    expect(() => ensureMailPort(port)).not.toThrow();
  });
});

describe('CreateImapMailbox checks the addresses it receives on', () => {
  const base = { workspaceId: WS, imapHost: 'imap.example.com', imapPort: 993, imapUser: 'u', imapPass: 'p' };

  it.each(NOT_ADDRESSES)('refuses the address %p and saves nothing', async (address) => {
    const repository = new MockMailboxRepository();
    await expect(new CreateImapMailbox(new FakeIdGenerator(), repository).execute({ ...base, address })).rejects.toThrow(DomainValidationError);
    expect(await repository.findAllByWorkspaceId(WS)).toEqual([]);
  });

  it('refuses an invalid alias', async () => {
    const service = new CreateImapMailbox(new FakeIdGenerator(), new MockMailboxRepository());
    await expect(service.execute({ ...base, address: 'support@example.com', acceptedAddresses: ['a@'] })).rejects.toThrow(DomainValidationError);
  });

  it('refuses an IMAP port out of range', async () => {
    const service = new CreateImapMailbox(new FakeIdGenerator(), new MockMailboxRepository());
    await expect(service.execute({ ...base, address: 'support@example.com', imapPort: 99999 })).rejects.toThrow('The IMAP port must be a whole number from 1 to 65535');
  });

  it('saves the address trimmed and the aliases cleaned', async () => {
    const mailbox = await new CreateImapMailbox(new FakeIdGenerator(), new MockMailboxRepository()).execute({
      ...base, address: ' support@example.com ', acceptedAddresses: ['sales@example.com', 'SALES@example.com', 'Support@example.com'],
    });
    expect(mailbox.address).toBe('support@example.com');
    expect(mailbox.acceptedAddresses).toEqual(['sales@example.com']);
  });
});

describe('UpdateMailbox checks the addresses it receives on', () => {
  let repository: MockMailboxRepository;
  let service: UpdateMailbox;

  beforeEach(() => {
    repository = new MockMailboxRepository();
    repository.seed(new Mailbox({
      id: 'mb', address: 'support@example.com', workspaceId: WS, isActive: true, type: MailboxType.IMAP,
      imapHost: 'imap.example.com', imapPort: 993, imapUser: 'u', imapPass: 'p', acceptedAddresses: ['sales@example.com'],
    }));
    service = new UpdateMailbox(repository);
  });

  it.each(NOT_ADDRESSES)('refuses the address %p and changes nothing', async (address) => {
    await expect(service.execute({ id: 'mb', workspaceId: WS, address, isActive: false })).rejects.toThrow(DomainValidationError);
    const mailbox = (await repository.findById('mb'))!;
    expect(mailbox.address).toBe('support@example.com');
    expect(mailbox.isActive).toBe(true);
  });

  it('refuses an invalid alias and keeps the saved ones', async () => {
    await expect(service.execute({ id: 'mb', workspaceId: WS, acceptedAddresses: ['help@example.com', 'not-an-address'] }))
      .rejects.toThrow('The alias "not-an-address" is not a valid email address');
    expect((await repository.findById('mb'))!.acceptedAddresses).toEqual(['sales@example.com']);
  });

  it('drops repeated aliases and the one equal to the new main address', async () => {
    const mailbox = await service.execute({
      id: 'mb', workspaceId: WS, address: 'help@example.com', acceptedAddresses: ['Help@example.com', 'sales@example.com', ' sales@example.com '],
    });
    expect(mailbox.acceptedAddresses).toEqual(['sales@example.com']);
  });

  it('stops listing an alias that became the main address', async () => {
    const mailbox = await service.execute({ id: 'mb', workspaceId: WS, address: 'Sales@example.com' });
    expect(mailbox.acceptedAddresses).toEqual([]);
  });

  it('refuses ports out of range with a clear message', async () => {
    await expect(service.execute({ id: 'mb', workspaceId: WS, imapPort: 0 })).rejects.toThrow('The IMAP port must be a whole number from 1 to 65535');
    await expect(service.execute({ id: 'mb', workspaceId: WS, smtpPort: 70000 })).rejects.toThrow('The SMTP port must be a whole number from 1 to 65535');
    expect((await repository.findById('mb'))!.imapPort).toBe(993);
  });
});
