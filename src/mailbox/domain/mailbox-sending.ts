import { DomainValidationError } from '../../shared/domain/errors';
import { ensureSavedPasswordStaysWithItsServer } from '../../shared/domain/stored-password';
import { Mailbox } from './entities/mailbox';
import { MailboxSendMode } from './enums/mailbox-send-mode.enum';

/** How a mailbox sends; undefined keeps what it has (a new mailbox: the defaults). */
export interface MailboxSendingProps {
  sendMode?: string;
  smtpHost?: string | null;
  smtpPort?: number | null;
  smtpUser?: string | null;
  /** Undefined keeps the saved one; null or empty clears it, to take the IMAP password (same server only). */
  smtpPass?: string | null;
  smtpEncryption?: string | null;
  fromName?: string | null;
  /** The address it sends as; null, empty or its own address: its own. */
  fromAddress?: string | null;
  replyFromAlias?: boolean;
}

/**
 * Sets how a mailbox sends, for a new mailbox and for an edit alike: its own server needs a host and
 * port, and a password unless it is the IMAP server. Throws a DomainValidationError otherwise.
 */
export function applyMailboxSending(mailbox: Mailbox, props: MailboxSendingProps): void {
  const savedSmtp = { host: mailbox.smtpHost, user: mailbox.smtpUser, password: mailbox.smtpPass };
  const next = {
    host: props.smtpHost !== undefined ? props.smtpHost : mailbox.smtpHost,
    user: props.smtpUser !== undefined ? props.smtpUser : mailbox.smtpUser,
    password: props.smtpPass,
  };
  // A saved SMTP password never follows the mailbox to another server or account
  if (props.smtpPass === undefined) ensureSavedPasswordStaysWithItsServer(next, savedSmtp);

  if (props.sendMode !== undefined) {
    // Replying as the mailbox through the workspace sender's server is gone: its own account does it
    if (props.sendMode === 'workspace-as-address') throw new DomainValidationError('This way of sending no longer exists: reply with the address\'s own account (any server and account, a relay\'s too) or as the workspace sender', 'send-mode-removed');
    if (!(Object.values(MailboxSendMode) as string[]).includes(props.sendMode)) throw new DomainValidationError('Unknown way of sending');
    mailbox.sendMode = props.sendMode as MailboxSendMode;
  }
  if (props.smtpHost !== undefined) mailbox.smtpHost = props.smtpHost?.trim() || null;
  if (props.smtpPort !== undefined) mailbox.smtpPort = props.smtpPort;
  if (props.smtpUser !== undefined) mailbox.smtpUser = props.smtpUser?.trim() || null;
  if (props.smtpPass !== undefined) {
    mailbox.smtpPass = props.smtpPass || null;
    mailbox.smtpPassUnreadable = false;
  }
  if (props.smtpEncryption !== undefined) mailbox.smtpEncryption = props.smtpEncryption;
  if (props.fromName !== undefined) mailbox.fromName = props.fromName?.trim() || null;
  if (props.fromAddress !== undefined) mailbox.fromAddress = sendAsAddress(props.fromAddress, mailbox.address);
  if (props.replyFromAlias !== undefined) mailbox.replyFromAlias = props.replyFromAlias;

  // An address that became its own (the mailbox's address was changed to it) is its own again
  if (mailbox.fromAddress && mailbox.fromAddress === mailbox.address.trim().toLowerCase()) mailbox.fromAddress = null;

  if (mailbox.sendMode === MailboxSendMode.OWN_SMTP) {
    if (!mailbox.smtpHost || !mailbox.smtpPort) throw new DomainValidationError('Sending with its own server needs the SMTP host and port');
    if (!mailbox.smtpPass && !mailbox.reusesImapPassword()) {
      throw new DomainValidationError('Type the SMTP password: the IMAP password is only used when SMTP is on the same server');
    }
  }
}

/**
 * The address a mailbox sends as, as saved: null for its own (empty, or its own address in any
 * case). Anything else must be one address, without a name: the name is fromName.
 */
export function sendAsAddress(value: string | null | undefined, ownAddress: string): string | null {
  const address = value?.trim().toLowerCase() ?? '';
  if (!address || address === ownAddress.trim().toLowerCase()) return null;
  if (!/^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(address)) throw new DomainValidationError('The address to send as is not a valid email address', 'invalid-from-address');
  return address;
}
