import { DomainValidationError } from '../../shared/domain/errors';
import { MailboxSendMode } from './enums/mailbox-send-mode.enum';

/**
 * Providers that already keep, in the account's Sent folder, what is sent through their SMTP
 * server: a copy saved by the helpdesk would show twice. Matched against the whole host, any case.
 */
const PROVIDERS_THAT_SAVE_SENT = [
  /^smtp\.gmail\.com$/,
  /^smtp\.googlemail\.com$/,
  /^.+\.gmail\.com$/,
  /^smtp\.office365\.com$/,
  /^outlook\.office365\.com$/,
  /^smtp-mail\.outlook\.com$/,
  /^smtp\.live\.com$/,
  /^smtp\.mail\.yahoo\.com$/,
  // Zoho has one host per region: smtp.zoho.com, smtp.zoho.eu, smtp.zoho.in, smtp.zoho.com.au…
  /^smtp\.zoho\.[a-z]+(\.[a-z]+)?$/,
  /^smtppro\.zoho\.[a-z]+(\.[a-z]+)?$/,
];

/** Whether this SMTP server already saves a copy of what is sent through it in the Sent folder. */
export function providerSavesSentCopy(smtpHost: string | null | undefined): boolean {
  const host = smtpHost?.trim().toLowerCase();
  if (!host) return false;
  return PROVIDERS_THAT_SAVE_SENT.some((pattern) => pattern.test(host));
}

/**
 * Whether a NEW mailbox saves a copy of what it sends in its Sent folder, when nobody said. The
 * client applies the same rule. Sending as the workspace sends nothing as the mailbox: never.
 * Borrowing the workspace's server: always, nothing else would put the copy in the mailbox.
 * Its own server: always, except providers that already do it themselves.
 */
export function defaultSaveSentCopy(sendMode: string | null | undefined, smtpHost: string | null | undefined): boolean {
  if (sendMode === MailboxSendMode.WORKSPACE_AS_ADDRESS) return true;
  if (sendMode === MailboxSendMode.OWN_SMTP) return !providerSavesSentCopy(smtpHost);
  return false;
}

/** An IMAP folder name to compare: trimmed, any case; INBOX is case-insensitive by the protocol. */
function folderKey(folder: string | null | undefined): string {
  const name = (folder ?? '').trim();
  return name.toUpperCase() === 'INBOX' ? 'INBOX' : name.toLowerCase();
}

/** Whether two folder names are the same folder (case aside, INBOX however it is written). */
export function sameMailFolder(a: string | null | undefined, b: string | null | undefined): boolean {
  return folderKey(a || 'INBOX') === folderKey(b || 'INBOX');
}

export const SENT_FOLDER_IS_READ_FOLDER = 'The Sent folder cannot be the folder this mailbox reads';

/**
 * The Sent folder must not be the folder the mailbox reads (no folder set reads INBOX): its own
 * replies would come back as new tickets. Null (detect it) passes; detection checks it again.
 */
export function ensureSentFolderDiffersFromReadFolder(sentFolder: string | null | undefined, imapFolder: string | null | undefined): void {
  if (!sentFolder) return;
  if (sameMailFolder(sentFolder, imapFolder)) throw new DomainValidationError(SENT_FOLDER_IS_READ_FOLDER);
}

/** A folder as an IMAP LIST answers it (imapflow's ListResponse, the part used here). */
export interface MailFolderEntry {
  path: string;
  specialUse?: string;
  /** How the special use was found: 'extension' (the server said so), 'name' (guessed from it), 'user'. */
  specialUseSource?: string;
}

/**
 * Where the copy goes: the folder chosen, else the one the server marks as Sent (the SPECIAL-USE
 * extension wins over a guess from the name). Null when none: no folder is created or guessed.
 */
export function pickSentFolder(folders: MailFolderEntry[], chosen?: string | null): string | null {
  if (chosen) return chosen;
  const sent = folders.filter((f) => f.specialUse === '\\Sent');
  const found = sent.find((f) => f.specialUseSource === 'extension') ?? sent.find((f) => f.specialUseSource === 'name') ?? sent[0];
  return found?.path ?? null;
}

export const SENT_FOLDER_NOT_FOUND = 'No Sent folder found: choose one';

/** Cleans a Sent folder sent by a client: empty means "detect it" (null); undefined keeps it. */
export function cleanSentFolder(folder: string | null | undefined): string | null | undefined {
  if (folder === undefined) return undefined;
  return folder?.trim() || null;
}

/** Saving a copy of what is sent; undefined keeps what it has (a new mailbox: see defaultSaveSentCopy). */
export interface MailboxSentCopyProps {
  saveSentCopy?: boolean;
  /** Null or empty detects the Sent folder. */
  sentFolder?: string | null;
}
