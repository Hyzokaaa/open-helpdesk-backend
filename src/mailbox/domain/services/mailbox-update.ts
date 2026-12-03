import { DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { MailboxSendMode } from '../enums/mailbox-send-mode.enum';
import { WorkspaceEmailSenderRepository } from '../../../workspace/domain/repositories/workspace-email-sender.repository';
import { MAILBOX_IS_WORKSPACE_SENDER, senderLinksMailbox } from '../../../workspace/domain/workspace-email-sender-mailbox';
import { ensureWildcardsNotShared } from '../mailbox-address-match';
import { ensureAcceptMode } from '../entities/mailbox';
import { ensureSavedPasswordStaysWithItsServer } from '../../../shared/domain/stored-password';
import { Mailbox } from '../entities/mailbox';
import { MailboxRepository } from '../repositories/mailbox.repository';
import { cleanAliases, cleanMailAddress, ensureMailPort, ensurePollInterval } from '../../../shared/domain/mail-address';
import { parseMutedNotices } from '../../../ticket/domain/customer-notices';
import { applyMailboxSending, MailboxSendingProps } from '../mailbox-sending';
import { ensureReadFromNotInFuture, readFromSincePaused } from '../mailbox-read-from';
import { cleanSentFolder, ensureSentFolderDiffersFromReadFolder, MailboxSentCopyProps } from '../mailbox-sent-copy';

interface UpdateMailboxProps extends MailboxSendingProps, MailboxSentCopyProps {
  id: string;
  /** The caller's workspace; `null` for the platform (system) mailbox. The update is refused when the mailbox belongs elsewhere. */
  workspaceId: string | null;
  address?: string;
  isActive?: boolean;
  imapHost?: string | null;
  imapPort?: number | null;
  imapUser?: string | null;
  imapPass?: string | null;
  imapTls?: boolean | null;
  encryption?: string;
  imapFolder?: string | null;
  pollInterval?: number | null;
  addressMode?: string;
  acceptedAddresses?: string[];
  /** The template for its new tickets; the tickets it already opened keep theirs. */
  customerNotices?: { muted: unknown };
  /** Undefined keeps it; null reads everything in the folder. */
  readFrom?: Date | null;
  /**
   * Resuming "since it was paused": "read from" becomes the earlier of the pause and the last good
   * poll (see readFromSincePaused), so nothing that arrived just before the pause is skipped.
   * Wins over `readFrom`; only with `isActive: true` on a paused mailbox.
   */
  readFromSincePaused?: boolean;
  postProcessAction?: string;
  postProcessFolder?: string | null;
  now?: Date;
}

export class UpdateMailbox {
  constructor(
    private readonly repository: MailboxRepository,
    /**
     * To refuse taking the workspace sender's mailbox off its own server. Needed wherever the way it
     * sends can change; pausing and resuming, which never touch it, can do without.
     */
    private readonly senders?: WorkspaceEmailSenderRepository,
  ) {}

  async execute(props: UpdateMailboxProps): Promise<Mailbox> {
    const mailbox = await this.repository.findById(props.id);
    if (!mailbox || mailbox.workspaceId !== props.workspaceId) {
      throw new EntityNotFoundError('Mailbox not found');
    }
    // The workspace sender sends with this mailbox's own server: replying through the workspace
    // sender instead would make the sender send through itself
    if (props.sendMode !== undefined && props.sendMode !== MailboxSendMode.OWN_SMTP && mailbox.workspaceId && this.senders) {
      const sender = await this.senders.findByWorkspaceId(mailbox.workspaceId);
      if (senderLinksMailbox(sender, mailbox.getId())) {
        throw new DomainValidationError('This mailbox is the workspace sender: choose another sender before changing how it sends', MAILBOX_IS_WORKSPACE_SENDER);
      }
    }
    ensureSavedPasswordStaysWithItsServer(
      {
        host: props.imapHost !== undefined ? props.imapHost : mailbox.imapHost,
        user: props.imapUser !== undefined ? props.imapUser : mailbox.imapUser,
        password: props.imapPass,
      },
      { host: mailbox.imapHost, user: mailbox.imapUser, password: mailbox.imapPass },
    );
    // Checked before anything changes, so a refused edit leaves the mailbox as it was
    const address = props.address !== undefined ? cleanMailAddress(props.address) : mailbox.address;
    const aliases = props.acceptedAddresses !== undefined ? cleanAliases(props.acceptedAddresses, address) : undefined;
    if (props.imapPort !== undefined && props.imapPort !== null) ensureMailPort(props.imapPort, 'The IMAP port');
    if (props.smtpPort !== undefined && props.smtpPort !== null) ensureMailPort(props.smtpPort, 'The SMTP port');
    // Checked only when it changes: a mailbox saved with an interval from before the 30 s to 1 h range can still be edited
    if (props.pollInterval != null && props.pollInterval !== mailbox.pollInterval) ensurePollInterval(props.pollInterval);
    const now = props.now ?? new Date();
    ensureReadFromNotInFuture(props.readFrom, now);
    const muted = props.customerNotices !== undefined ? parseMutedNotices(props.customerNotices?.muted) : undefined;
    // Worked out before the pause is cleared below
    const resumesSincePaused = props.readFromSincePaused === true && props.isActive === true && !mailbox.isActive;
    const readFrom = resumesSincePaused ? readFromSincePaused(mailbox) : props.readFrom;
    // The Sent folder and the folder it reads, as they will be after the edit
    const typedSentFolder = cleanSentFolder(props.sentFolder);
    const sentFolder = typedSentFolder !== undefined ? typedSentFolder : mailbox.sentFolder;
    ensureSentFolderDiffersFromReadFolder(sentFolder, props.imapFolder !== undefined ? props.imapFolder : mailbox.imapFolder);
    // Its wildcards as they will be saved, on the inbox it will read: both may change in this edit
    if (mailbox.workspaceId) {
      ensureWildcardsNotShared({
        getId: () => mailbox.getId(),
        address,
        addressMode: props.addressMode ?? mailbox.addressMode,
        acceptedAddresses: aliases ?? mailbox.acceptedAddresses,
        imapHost: props.imapHost !== undefined ? props.imapHost : mailbox.imapHost,
        imapUser: props.imapUser !== undefined ? props.imapUser : mailbox.imapUser,
        imapFolder: props.imapFolder !== undefined ? props.imapFolder : mailbox.imapFolder,
      }, await this.repository.findAllByWorkspaceId(mailbox.workspaceId));
    }

    mailbox.address = address;
    if (props.isActive !== undefined && props.isActive !== mailbox.isActive) {
      // Paused: remembered since when, so resuming can read what arrived meanwhile
      mailbox.pausedAt = props.isActive ? null : now;
      mailbox.isActive = props.isActive;
    }
    if (readFrom !== undefined) mailbox.readFrom = readFrom;
    if (muted !== undefined) mailbox.customerNotices = { muted };
    if (props.imapHost !== undefined) mailbox.imapHost = props.imapHost;
    if (props.imapPort !== undefined) mailbox.imapPort = props.imapPort;
    if (props.imapUser !== undefined) mailbox.imapUser = props.imapUser;
    if (props.imapPass !== undefined) mailbox.imapPass = props.imapPass;
    if (props.imapTls !== undefined) mailbox.imapTls = props.imapTls;
    if (props.encryption !== undefined) mailbox.encryption = props.encryption;
    if (props.imapFolder !== undefined) mailbox.imapFolder = props.imapFolder;
    if (props.pollInterval !== undefined) mailbox.pollInterval = props.pollInterval;
    if (props.addressMode !== undefined) {
      ensureAcceptMode(props.addressMode);
      mailbox.addressMode = props.addressMode;
      // The admin has seen and saved how it accepts emails now
      mailbox.catchAllRemoved = false;
    }
    if (aliases) {
      mailbox.acceptedAddresses = aliases;
    } else if (props.address !== undefined) {
      // A new main address that was an alias is not listed twice; aliases saved before are not re-checked here
      const main = address.toLowerCase();
      mailbox.acceptedAddresses = mailbox.acceptedAddresses.filter((a) => a.toLowerCase() !== main);
    }
    if (props.postProcessAction !== undefined) mailbox.postProcessAction = props.postProcessAction;
    if (props.postProcessFolder !== undefined) mailbox.postProcessFolder = props.postProcessFolder;
    if (props.saveSentCopy !== undefined) mailbox.saveSentCopy = props.saveSentCopy;
    mailbox.sentFolder = sentFolder;
    applyMailboxSending(mailbox, props);

    await this.repository.update(mailbox);
    return mailbox;
  }
}
