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
  if (props.replyFromAlias !== undefined) mailbox.replyFromAlias = props.replyFromAlias;

  if (mailbox.sendMode === MailboxSendMode.OWN_SMTP) {
    if (!mailbox.smtpHost || !mailbox.smtpPort) throw new DomainValidationError('Sending with its own server needs the SMTP host and port');
    if (!mailbox.smtpPass && !mailbox.reusesImapPassword()) {
      throw new DomainValidationError('Type the SMTP password: the IMAP password is only used when SMTP is on the same server');
    }
  }
}
