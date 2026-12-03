import { ensureAcceptMode } from '../entities/mailbox';
import { ensureWildcardsNotShared } from '../mailbox-address-match';
import { IdGenerator } from '../../../shared/domain/id-generator';
import { Mailbox } from '../entities/mailbox';
import { MailboxRepository } from '../repositories/mailbox.repository';
import { MailboxType } from '../enums/mailbox-type.enum';
import { DEFAULT_POLL_INTERVAL, cleanAliases, cleanMailAddress, ensureMailPort, ensurePollInterval } from '../../../shared/domain/mail-address';
import { parseMutedNotices } from '../../../ticket/domain/customer-notices';
import { applyMailboxSending, MailboxSendingProps } from '../mailbox-sending';
import { ensureReadFromNotInFuture } from '../mailbox-read-from';
import { cleanSentFolder, defaultSaveSentCopy, ensureSentFolderDiffersFromReadFolder, MailboxSentCopyProps } from '../mailbox-sent-copy';

/** The sending fields are those of an edit, so the mailbox is complete before its first poll. */
interface CreateImapMailboxProps extends MailboxSendingProps, MailboxSentCopyProps {
  workspaceId: string | null;
  address: string;
  imapHost: string;
  imapPort: number;
  imapUser: string;
  imapPass: string;
  imapTls?: boolean;
  encryption?: string;
  imapFolder?: string;
  pollInterval?: number;
  addressMode?: string;
  acceptedAddresses?: string[];
  /** The kinds of customer email its tickets do not send (`'all'` or a list); checked here. */
  customerNotices?: { muted: unknown } | null;
  /** Mail that arrived before this moment is never read; null or absent reads everything. */
  readFrom?: Date | null;
  /** Saved paused: it reads nothing until it is resumed. */
  startPaused?: boolean;
  postProcessAction?: string;
  postProcessFolder?: string | null;
  now?: Date;
}

export class CreateImapMailbox {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: MailboxRepository,
  ) {}

  async execute(props: CreateImapMailboxProps): Promise<Mailbox> {
    ensureAcceptMode(props.addressMode);
    // A mailbox that can never receive mail would be saved and silently match nothing
    const address = cleanMailAddress(props.address);
    ensureMailPort(props.imapPort, 'The IMAP port');
    if (props.pollInterval != null) ensurePollInterval(props.pollInterval);
    const now = props.now ?? new Date();
    ensureReadFromNotInFuture(props.readFrom, now);
    const customerNotices = props.customerNotices ? { muted: parseMutedNotices(props.customerNotices.muted) } : { muted: [] };
    // It reads right away unless it was asked to wait
    const paused = props.startPaused === true;
    const mailbox = new Mailbox({
      id: this.idGenerator.create(),
      address,
      workspaceId: props.workspaceId,
      isActive: !paused,
      pausedAt: paused ? now : null,
      readFrom: props.readFrom ?? null,
      type: MailboxType.IMAP,
      imapHost: props.imapHost,
      imapPort: props.imapPort,
      imapUser: props.imapUser,
      imapPass: props.imapPass,
      imapTls: props.imapTls ?? true,
      encryption: props.encryption ?? 'tls',
      imapFolder: props.imapFolder ?? 'INBOX',
      pollInterval: props.pollInterval ?? DEFAULT_POLL_INTERVAL,
      // Only email sent to the address itself, unless aliases are listed
      addressMode: props.addressMode ?? 'address',
      acceptedAddresses: cleanAliases(props.acceptedAddresses ?? [], address),
      customerNotices,
      postProcessAction: props.postProcessAction,
      postProcessFolder: props.postProcessFolder,
    });
    // How it sends, checked as an edit checks it: the first tickets it opens already reply the right way
    applyMailboxSending(mailbox, props);
    // Not said: on unless its provider already keeps what is sent (and never when it sends as the workspace)
    mailbox.saveSentCopy = props.saveSentCopy ?? defaultSaveSentCopy(mailbox.sendMode, mailbox.smtpHost);
    mailbox.sentFolder = cleanSentFolder(props.sentFolder) ?? null;
    ensureSentFolderDiffersFromReadFolder(mailbox.sentFolder, mailbox.imapFolder);
    if (props.workspaceId) ensureWildcardsNotShared(mailbox, await this.repository.findAllByWorkspaceId(props.workspaceId));

    await this.repository.create(mailbox);
    return mailbox;
  }
}
