import { DomainValidationError } from '../../../src/shared/domain/errors';
import { Mailbox } from '../../../src/mailbox/domain/entities/mailbox';
import { MailboxType } from '../../../src/mailbox/domain/enums/mailbox-type.enum';
import { MailboxSendMode } from '../../../src/mailbox/domain/enums/mailbox-send-mode.enum';
import {
  defaultSaveSentCopy,
  ensureSentFolderDiffersFromReadFolder,
  pickSentFolder,
  providerSavesSentCopy,
  sameMailFolder,
  SENT_FOLDER_IS_READ_FOLDER,
} from '../../../src/mailbox/domain/mailbox-sent-copy';
import { CreateImapMailbox } from '../../../src/mailbox/domain/services/mailbox-create-imap';
import { UpdateMailbox } from '../../../src/mailbox/domain/services/mailbox-update';
import { MockMailboxRepository } from '../../mocks/mock-mailbox.repository';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';

const WS = 'ws-1';

describe('defaultSaveSentCopy: what a new mailbox does when nobody said', () => {
  it.each([
    'smtp.gmail.com',
    'smtp.googlemail.com',
    'smtp-relay.gmail.com',
    'aspmx.l.gmail.com',
    'smtp.office365.com',
    'outlook.office365.com',
    'smtp-mail.outlook.com',
    'smtp.live.com',
    'smtp.mail.yahoo.com',
    'smtp.zoho.com',
    'smtp.zoho.eu',
    'smtp.zoho.in',
    'smtp.zoho.com.au',
    'smtppro.zoho.com',
    'smtppro.zoho.eu',
    'SMTP.Gmail.COM',
    '  smtp.office365.com  ',
  ])('own server at %s: off, the provider already keeps what is sent', (host) => {
    expect(providerSavesSentCopy(host)).toBe(true);
    expect(defaultSaveSentCopy(MailboxSendMode.OWN_SMTP, host)).toBe(false);
  });

  it.each([
    'mail.itss.example',
    'smtp.example.com',
    'gmail.com',
    'smtp.gmail.com.evil.example',
    'notsmtp.gmail.co',
    'smtp.office365.com.example',
    'mail.zoho.com',
    'smtp.zohomail.com',
    'smtp.mail.yahoo.co.uk',
    'smtp.outlook.com',
  ])('own server at %s: on', (host) => {
    expect(providerSavesSentCopy(host)).toBe(false);
    expect(defaultSaveSentCopy(MailboxSendMode.OWN_SMTP, host)).toBe(true);
  });

  it('own server with no host yet: on', () => {
    expect(defaultSaveSentCopy(MailboxSendMode.OWN_SMTP, null)).toBe(true);
    expect(defaultSaveSentCopy(MailboxSendMode.OWN_SMTP, '')).toBe(true);
  });

  it('borrowing the workspace server: on, even with a provider host (nothing else puts the copy in the mailbox)', () => {
    expect(defaultSaveSentCopy(MailboxSendMode.WORKSPACE_AS_ADDRESS, null)).toBe(true);
    expect(defaultSaveSentCopy(MailboxSendMode.WORKSPACE_AS_ADDRESS, 'smtp.gmail.com')).toBe(true);
  });

  it('sending as the workspace, or no mode: off', () => {
    expect(defaultSaveSentCopy(MailboxSendMode.WORKSPACE, 'mail.itss.example')).toBe(false);
    expect(defaultSaveSentCopy(undefined, 'mail.itss.example')).toBe(false);
    expect(defaultSaveSentCopy(null, null)).toBe(false);
  });
});

describe('The Sent folder is never the folder the mailbox reads', () => {
  it('compares folder names in any case, INBOX however it is written', () => {
    expect(sameMailFolder('inbox', 'INBOX')).toBe(true);
    expect(sameMailFolder('Inbox', null)).toBe(true);
    expect(sameMailFolder('Sent', 'sent')).toBe(true);
    expect(sameMailFolder(' Sent ', 'Sent')).toBe(true);
    expect(sameMailFolder('Sent', 'INBOX')).toBe(false);
    expect(sameMailFolder('INBOX/Sent', 'INBOX')).toBe(false);
  });

  it('refuses a Sent folder equal to the read folder, with the message the client shows', () => {
    expect(() => ensureSentFolderDiffersFromReadFolder('inbox', 'INBOX')).toThrow(DomainValidationError);
    expect(() => ensureSentFolderDiffersFromReadFolder('INBOX', null)).toThrow(SENT_FOLDER_IS_READ_FOLDER);
    expect(() => ensureSentFolderDiffersFromReadFolder('Support', 'support')).toThrow('The Sent folder cannot be the folder this mailbox reads');
  });

  it('takes another folder, and no folder (detect it)', () => {
    expect(() => ensureSentFolderDiffersFromReadFolder('Sent', 'INBOX')).not.toThrow();
    expect(() => ensureSentFolderDiffersFromReadFolder(null, 'INBOX')).not.toThrow();
    expect(() => ensureSentFolderDiffersFromReadFolder(undefined, 'Sent')).not.toThrow();
  });
});

describe('pickSentFolder: where the copy goes', () => {
  const folders = [
    { path: 'INBOX', specialUse: '\\Inbox', specialUseSource: 'name' },
    { path: 'Sent Messages', specialUse: '\\Sent', specialUseSource: 'name' },
    { path: 'Gesendet', specialUse: '\\Sent', specialUseSource: 'extension' },
    { path: 'Trash', specialUse: '\\Trash', specialUseSource: 'extension' },
  ];

  it('the folder chosen wins over anything detected', () => {
    expect(pickSentFolder(folders, 'Archive/Sent')).toBe('Archive/Sent');
  });

  it('the server marking it (SPECIAL-USE) wins over a guess from the name', () => {
    expect(pickSentFolder(folders)).toBe('Gesendet');
    expect(pickSentFolder(folders, null)).toBe('Gesendet');
  });

  it('a guess from the name when the server marks none', () => {
    expect(pickSentFolder(folders.filter((f) => f.specialUseSource !== 'extension' || f.specialUse !== '\\Sent'))).toBe('Sent Messages');
    expect(pickSentFolder([
      { path: 'Other', specialUse: '\\Sent', specialUseSource: 'user' },
      { path: 'Sent', specialUse: '\\Sent', specialUseSource: 'name' },
    ])).toBe('Sent');
  });

  it('none: null, nothing guessed from other folders', () => {
    expect(pickSentFolder([{ path: 'INBOX' }, { path: 'Sent-ish' }, { path: 'Trash', specialUse: '\\Trash', specialUseSource: 'extension' }])).toBeNull();
    expect(pickSentFolder([])).toBeNull();
  });
});

describe('Creating a mailbox: saving a copy of what it sends', () => {
  const create = (props: Record<string, unknown> = {}) => new CreateImapMailbox(new FakeIdGenerator(), new MockMailboxRepository()).execute({
    workspaceId: WS, address: 'abuse@itss.example', imapHost: 'mail.itss.example', imapPort: 993, imapUser: 'abuse@itss.example', imapPass: 'p',
    ...props,
  });

  it('applies the default when it is not said: on for its own server, off for Gmail, on borrowing the workspace server, off as the workspace', async () => {
    expect((await create({ sendMode: 'own-smtp', smtpHost: 'mail.itss.example', smtpPort: 465 })).saveSentCopy).toBe(true);
    expect((await create({ sendMode: 'own-smtp', smtpHost: 'smtp.gmail.com', smtpPort: 465, smtpPass: 's' })).saveSentCopy).toBe(false);
    expect((await create({ sendMode: 'workspace-as-address' })).saveSentCopy).toBe(true);
    expect((await create()).saveSentCopy).toBe(false);
  });

  it('respects what was said, either way', async () => {
    expect((await create({ sendMode: 'own-smtp', smtpHost: 'smtp.gmail.com', smtpPort: 465, smtpPass: 's', saveSentCopy: true })).saveSentCopy).toBe(true);
    expect((await create({ sendMode: 'own-smtp', smtpHost: 'mail.itss.example', smtpPort: 465, saveSentCopy: false })).saveSentCopy).toBe(false);
  });

  it('keeps the folder chosen, trimmed; empty or absent detects it', async () => {
    expect((await create({ sendMode: 'workspace-as-address', sentFolder: ' Sent Items ' })).sentFolder).toBe('Sent Items');
    expect((await create({ sendMode: 'workspace-as-address', sentFolder: '' })).sentFolder).toBeNull();
    expect((await create({ sendMode: 'workspace-as-address' })).sentFolder).toBeNull();
  });

  it('refuses the folder it reads as Sent folder, saving nothing', async () => {
    const repository = new MockMailboxRepository();
    const service = new CreateImapMailbox(new FakeIdGenerator(), repository);
    await expect(service.execute({
      workspaceId: WS, address: 'abuse@itss.example', imapHost: 'mail.itss.example', imapPort: 993, imapUser: 'u', imapPass: 'p',
      imapFolder: 'Support', sentFolder: 'SUPPORT',
    })).rejects.toThrow(SENT_FOLDER_IS_READ_FOLDER);
    await expect(service.execute({
      workspaceId: WS, address: 'abuse@itss.example', imapHost: 'mail.itss.example', imapPort: 993, imapUser: 'u', imapPass: 'p', sentFolder: 'inbox',
    })).rejects.toThrow(SENT_FOLDER_IS_READ_FOLDER);
    expect(await repository.findAllByWorkspaceId(WS)).toEqual([]);
  });

  it('starts with no copy failure recorded', async () => {
    const created = await create({ sendMode: 'workspace-as-address' });
    expect(created.lastSentCopyError).toBeNull();
    expect(created.lastSentCopyErrorAt).toBeNull();
  });
});

describe('Editing a mailbox: saving a copy of what it sends', () => {
  const saved = (extra: Partial<ConstructorParameters<typeof Mailbox>[0]> = {}) => new Mailbox({
    id: 'mb', address: 'abuse@itss.example', workspaceId: WS, isActive: true, type: MailboxType.IMAP,
    imapHost: 'mail.itss.example', imapPort: 993, imapUser: 'u', imapPass: 'p', imapFolder: 'INBOX',
    sendMode: MailboxSendMode.WORKSPACE_AS_ADDRESS, ...extra,
  });
  const update = async (m: Mailbox, props: Record<string, unknown>) => {
    const repository = new MockMailboxRepository();
    repository.seed(m);
    return new UpdateMailbox(repository).execute({ id: 'mb', workspaceId: WS, ...props });
  };

  it('an existing mailbox (as migrated) does not save copies until it is turned on', () => {
    const m = saved();
    expect(m.saveSentCopy).toBe(false);
    expect(m.sentFolder).toBeNull();
  });

  it('turns it on and off, and sets or clears the folder', async () => {
    const on = await update(saved(), { saveSentCopy: true, sentFolder: 'Sent' });
    expect(on.saveSentCopy).toBe(true);
    expect(on.sentFolder).toBe('Sent');

    const detect = await update(saved({ saveSentCopy: true, sentFolder: 'Sent' }), { sentFolder: null });
    expect(detect.sentFolder).toBeNull();
    expect(detect.saveSentCopy).toBe(true);

    const off = await update(saved({ saveSentCopy: true, sentFolder: 'Sent' }), { saveSentCopy: false });
    expect(off.saveSentCopy).toBe(false);
    expect(off.sentFolder).toBe('Sent');
  });

  it('never applies the default on an edit: changing how it sends keeps the choice', async () => {
    const edited = await update(saved({ saveSentCopy: false }), { sendMode: 'own-smtp', smtpHost: 'mail.itss.example', smtpPort: 465 });
    expect(edited.saveSentCopy).toBe(false);
    const kept = await update(saved({ saveSentCopy: true }), { sendMode: 'own-smtp', smtpHost: 'smtp.gmail.com', smtpPort: 465, smtpPass: 's' });
    expect(kept.saveSentCopy).toBe(true);
  });

  it('refuses a Sent folder equal to the read folder, also when the read folder is the one changing, and leaves the mailbox as it was', async () => {
    const m = saved({ saveSentCopy: true, sentFolder: 'Sent', imapFolder: 'INBOX' });
    await expect(update(m, { sentFolder: 'Inbox' })).rejects.toThrow(SENT_FOLDER_IS_READ_FOLDER);
    expect(m.sentFolder).toBe('Sent');
    await expect(update(m, { imapFolder: 'sent' })).rejects.toThrow(SENT_FOLDER_IS_READ_FOLDER);
    expect(m.imapFolder).toBe('INBOX');
    await expect(update(m, { imapFolder: 'Support', sentFolder: 'Support' })).rejects.toThrow(DomainValidationError);
    expect(m.imapFolder).toBe('INBOX');
  });
});
