import { DomainValidationError, EntityNotFoundError } from '../../shared/domain/errors';
import { Mailbox } from '../../mailbox/domain/entities/mailbox';
import { MailboxSendMode } from '../../mailbox/domain/enums/mailbox-send-mode.enum';
import { MailboxType } from '../../mailbox/domain/enums/mailbox-type.enum';
import { WorkspaceEmailSender } from './entities/workspace-email-sender';

/** The error code of a change refused because the mailbox is the workspace sender. */
export const MAILBOX_IS_WORKSPACE_SENDER = 'mailbox-is-workspace-sender';
/** The error code of a mailbox that cannot be the workspace sender: it does not send with its own server. */
export const MAILBOX_CANNOT_BE_WORKSPACE_SENDER = 'mailbox-cannot-be-workspace-sender';

/**
 * Whether a mailbox can be the workspace sender: one of that workspace that sends with its own
 * server. One replying through the workspace sender ("workspace" or "workspace-as-address") never
 * can: the sender would send through itself.
 */
export function canBeWorkspaceSender(mailbox: Mailbox, workspaceId: string): boolean {
  return mailbox.workspaceId === workspaceId
    && mailbox.type === MailboxType.IMAP
    && mailbox.sendMode === MailboxSendMode.OWN_SMTP
    && !!mailbox.smtpHost
    && !!mailbox.smtpPort;
}

/** Throws unless the mailbox can be the workspace sender; one of another workspace is not found. */
export function ensureCanBeWorkspaceSender(mailbox: Mailbox | null, workspaceId: string): asserts mailbox is Mailbox {
  if (!mailbox || mailbox.workspaceId !== workspaceId) throw new EntityNotFoundError('Mailbox not found');
  if (!canBeWorkspaceSender(mailbox, workspaceId)) {
    throw new DomainValidationError('Only a mailbox that sends with its own server can be the workspace sender', MAILBOX_CANNOT_BE_WORKSPACE_SENDER);
  }
}

/** Whether the sender is linked to this mailbox. */
export function senderLinksMailbox(sender: WorkspaceEmailSender | null, mailboxId: string): boolean {
  return !!sender && sender.mailboxId === mailboxId;
}

/**
 * Gives a sender loaded from storage the mailbox it is linked to, only while that mailbox can send
 * for it: a missing one, one of another workspace or one that no longer sends by itself is left
 * out, and the sender falls back to the server saved on it.
 */
export function attachLinkedMailbox(sender: WorkspaceEmailSender, mailbox: Mailbox | null): void {
  sender.mailbox = mailbox && sender.mailboxId === mailbox.getId() && canBeWorkspaceSender(mailbox, sender.workspaceId) ? mailbox : null;
}

/** Links the sender to the mailbox: from now on it sends with the mailbox's current settings. */
export function linkSenderToMailbox(sender: WorkspaceEmailSender, mailbox: Mailbox): void {
  sender.mailboxId = mailbox.getId();
  sender.mailbox = mailbox;
}

/**
 * Turns a sender linked to the mailbox into a server of its own with a copy of that mailbox's
 * settings (server, port, encryption, account and password, including the receiving account's when
 * it signs in with it, and the From), for when the mailbox goes away: the workspace keeps sending
 * as it did. A password that cannot be read is not copied: it has to be typed again.
 */
export function copyMailboxServerToSender(sender: WorkspaceEmailSender, mailbox: Mailbox): void {
  const config = mailbox.smtpConfig(null);
  if (config) {
    sender.smtpHost = config.host;
    sender.smtpPort = config.port;
    sender.smtpUser = config.user;
    sender.smtpPass = config.pass;
    sender.smtpPassUnreadable = false;
    sender.encryption = config.encryption;
  }
  sender.smtpFrom = mailbox.address;
  sender.fromEmail = mailbox.address;
  sender.fromName = mailbox.fromName;
  sender.mailboxId = null;
  sender.mailbox = null;
}
