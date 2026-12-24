import { Id } from '../../../shared/domain/id';
import { MailboxType } from '../enums/mailbox-type.enum';
import { DomainValidationError } from '../../../shared/domain/errors';
import { MailboxSendMode } from '../enums/mailbox-send-mode.enum';
import { SmtpConfig, WorkspaceEmailSender } from '../../../workspace/domain/entities/workspace-email-sender';
import { CustomerNotices, noCustomerNoticesMuted } from '../../../ticket/domain/customer-notices';

interface Props {
  id: string;
  address: string;
  workspaceId: string | null;
  isActive: boolean;
  type?: MailboxType;
  imapHost?: string | null;
  imapPort?: number | null;
  imapUser?: string | null;
  imapPass?: string | null;
  imapPassUnreadable?: boolean;
  imapTls?: boolean | null;
  encryption?: string;
  imapFolder?: string | null;
  pollInterval?: number | null;
  lastSyncAt?: Date | null;
  lastSyncDuration?: number | null;
  lastError?: string | null;
  addressMode?: string;
  acceptedAddresses?: string[];
  customerNotices?: CustomerNotices;
  readFrom?: Date | null;
  pausedAt?: Date | null;
  postProcessAction?: string;
  postProcessFolder?: string | null;
  sendMode?: MailboxSendMode;
  smtpHost?: string | null;
  smtpPort?: number | null;
  smtpUser?: string | null;
  smtpPass?: string | null;
  smtpPassUnreadable?: boolean;
  smtpEncryption?: string | null;
  fromName?: string | null;
  fromAddress?: string | null;
  lastSendError?: string | null;
  lastSendErrorAt?: Date | null;
  catchAllRemoved?: boolean;
  replyFromAlias?: boolean;
  saveSentCopy?: boolean;
  sentFolder?: string | null;
  lastSentCopyError?: string | null;
  lastSentCopyErrorAt?: Date | null;
  createdAt?: Date | null;
}

/** How a mailbox decides which emails become tickets; catch-all ("all") is no longer offered. */
export const ACCEPT_MODES = ['address', 'aliases'];

export function ensureAcceptMode(mode: string | undefined): void {
  if (mode === undefined || ACCEPT_MODES.includes(mode)) return;
  if (mode === 'all') throw new DomainValidationError('Catch-all is no longer available: add the addresses you receive on as aliases');
  throw new DomainValidationError('Unknown way of accepting emails');
}

/** Two server names that are the same one (case and spaces aside). */
/** Why a mailbox's replies cannot go out (see Mailbox.sendingProblem). */
export type MailboxSendingProblem = 'mailbox-sending-incomplete' | 'no-workspace-sender';

export function sameHost(a: string | null | undefined, b: string | null | undefined): boolean {
  return !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
}

export class Mailbox {
  readonly id: Id;
  address: string;
  workspaceId: string | null;
  isActive: boolean;
  type: MailboxType;
  imapHost: string | null;
  imapPort: number | null;
  imapUser: string | null;
  imapPass: string | null;
  /** The saved password can no longer be read (the encryption key changed): it has to be entered again. */
  imapPassUnreadable: boolean;
  imapTls: boolean | null;
  encryption: string;
  imapFolder: string | null;
  pollInterval: number | null;
  lastSyncAt: Date | null;
  lastSyncDuration: number | null;
  lastError: string | null;
  addressMode: string;
  acceptedAddresses: string[];
  /** What the customers of the tickets it opens do not get: copied to each ticket when it is created. */
  customerNotices: CustomerNotices;
  /** Mail that arrived before this moment is never read; null reads everything in the folder. */
  readFrom: Date | null;
  /** Since when it is paused; null while it reads. */
  pausedAt: Date | null;
  postProcessAction: string;
  postProcessFolder: string | null;
  /** How replies to its tickets go out: see MailboxSendMode. */
  sendMode: MailboxSendMode;
  /** Its own SMTP server, for OWN_SMTP; user and password left empty take the IMAP ones. */
  smtpHost: string | null;
  smtpPort: number | null;
  smtpUser: string | null;
  smtpPass: string | null;
  smtpPassUnreadable: boolean;
  smtpEncryption: string | null;
  /** The name replies show next to its address ("Abuse desk"); empty, the address alone. */
  fromName: string | null;
  /**
   * The address its replies go out as, through its own server, when it is not its own (a noreply,
   * another department's): null, its own address. Replies still ask the customer to answer to
   * this mailbox, and that address counts as one of the helpdesk's own (no loops).
   */
  fromAddress: string | null;
  /** The last time sending from it failed, and why: shown on the mailbox until a send works. */
  lastSendError: string | null;
  lastSendErrorAt: Date | null;
  /** It accepted every email of its mailbox until catch-all was removed: the settings say so until it is saved again. */
  catchAllRemoved: boolean;
  /** With aliases, replies go out from the alias the customer wrote to (when it sends as itself). */
  replyFromAlias: boolean;
  /** Each email sent as the mailbox is also saved (IMAP APPEND) in its Sent folder. */
  saveSentCopy: boolean;
  /** The folder the copies go to; null detects the one the server marks as Sent. */
  sentFolder: string | null;
  /** The last time saving the copy failed, and why: shown on the mailbox until a copy is saved. */
  lastSentCopyError: string | null;
  lastSentCopyErrorAt: Date | null;
  /** When it was connected: mail the server received before is old mail (see arrivedBeforeConnecting). Set by the database; null until saved. */
  readonly createdAt: Date | null;

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.address = props.address;
    this.workspaceId = props.workspaceId;
    this.isActive = props.isActive;
    this.type = props.type ?? MailboxType.IMAP;
    this.imapHost = props.imapHost ?? null;
    this.imapPort = props.imapPort ?? null;
    this.imapUser = props.imapUser ?? null;
    this.imapPass = props.imapPass ?? null;
    this.imapPassUnreadable = props.imapPassUnreadable ?? false;
    this.imapTls = props.imapTls ?? null;
    this.encryption = props.encryption ?? 'tls';
    this.imapFolder = props.imapFolder ?? null;
    this.pollInterval = props.pollInterval ?? null;
    this.lastSyncAt = props.lastSyncAt ?? null;
    this.lastSyncDuration = props.lastSyncDuration ?? null;
    this.lastError = props.lastError ?? null;
    this.addressMode = props.addressMode ?? 'address';
    this.acceptedAddresses = props.acceptedAddresses ?? [];
    this.customerNotices = props.customerNotices ?? noCustomerNoticesMuted();
    this.readFrom = props.readFrom ?? null;
    this.pausedAt = props.pausedAt ?? null;
    this.postProcessAction = props.postProcessAction ?? 'none';
    this.postProcessFolder = props.postProcessFolder ?? null;
    this.sendMode = props.sendMode ?? MailboxSendMode.WORKSPACE;
    this.smtpHost = props.smtpHost ?? null;
    this.smtpPort = props.smtpPort ?? null;
    this.smtpUser = props.smtpUser ?? null;
    this.smtpPass = props.smtpPass ?? null;
    this.smtpPassUnreadable = props.smtpPassUnreadable ?? false;
    this.smtpEncryption = props.smtpEncryption ?? null;
    this.fromName = props.fromName ?? null;
    this.fromAddress = props.fromAddress ?? null;
    this.lastSendError = props.lastSendError ?? null;
    this.lastSendErrorAt = props.lastSendErrorAt ?? null;
    this.catchAllRemoved = props.catchAllRemoved ?? false;
    this.replyFromAlias = props.replyFromAlias ?? true;
    this.saveSentCopy = props.saveSentCopy ?? false;
    this.sentFolder = props.sentFolder ?? null;
    this.lastSentCopyError = props.lastSentCopyError ?? null;
    this.lastSentCopyErrorAt = props.lastSentCopyErrorAt ?? null;
    this.createdAt = props.createdAt ?? null;
  }

  /**
   * Whether its SMTP server takes the IMAP password: only when no SMTP password is saved and both
   * are the same server. Anywhere else the IMAP password would be handed to a server it is not for.
   */
  reusesImapPassword(): boolean {
    return !this.smtpPass && sameHost(this.smtpHost, this.imapHost);
  }

  /**
   * The From of replies sent as this mailbox: "Name <address>", or the address alone. The address is
   * the one set to send as, when there is one; else the alias the customer wrote to when the mailbox
   * replies from aliases and that one is its own; else its own address.
   */
  fromHeader(receivedAddress?: string | null): string {
    const address = this.fromAddress ?? this.replyAddress(receivedAddress);
    return this.fromName ? `${this.fromName} <${address}>` : address;
  }

  /**
   * The address replies go out from: an exact alias of this mailbox the email was sent to, else its own.
   * An address that only matched a wildcard is never one: its server may not let the account send as
   * it, and anyone could pick it by writing to it, so those replies come from the main address.
   */
  replyAddress(receivedAddress?: string | null): string {
    const alias = receivedAddress?.trim().toLowerCase();
    if (!alias || !this.replyFromAlias || this.addressMode !== 'aliases') return this.address;
    const own = this.acceptedAddresses.find((a) => a.toLowerCase() === alias);
    return own ?? this.address;
  }

  /**
   * The SMTP settings replies to its tickets are sent with, as itself: null when it replies as the
   * workspace sender (WORKSPACE), or when its own server is not complete (see sendingProblem).
   */
  smtpConfig(receivedAddress?: string | null): SmtpConfig | null {
    if (this.sendMode !== MailboxSendMode.OWN_SMTP || !this.smtpHost?.trim() || !this.smtpPort) return null;
    return {
      host: this.smtpHost,
      port: this.smtpPort,
      user: this.smtpUser || this.imapUser || this.address,
      pass: this.smtpPass || (this.reusesImapPassword() ? this.imapPass ?? '' : ''),
      from: this.fromHeader(receivedAddress),
      secure: this.smtpPort === 465,
      encryption: this.smtpEncryption ?? 'tls',
    };
  }

  /**
   * Why replies to its tickets cannot go out, or null when they can. A mailbox never borrows
   * another sender: one with its own server that is not complete, or one replying as a workspace
   * sender that does not exist, sends nothing (never the installation's address), and says so.
   */
  sendingProblem(workspaceSender: WorkspaceEmailSender | null): MailboxSendingProblem | null {
    if (this.sendMode === MailboxSendMode.OWN_SMTP) return this.smtpConfig() ? null : 'mailbox-sending-incomplete';
    return workspaceSender?.hasServer() ? null : 'no-workspace-sender';
  }

  getId(): string {
    return this.id.get();
  }
}
