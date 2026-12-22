import {
  IsArray,
  IsBoolean,
  IsInt,
  IsISO8601,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

/**
 * Mailbox edits. The mailbox is identified by the URL, never by the body:
 * there is deliberately no `id` or `workspaceId` field here, and the global
 * `whitelist: true` ValidationPipe strips them if a client sends them.
 * `@IsOptional()` also lets a field through as `null`, which clears it.
 */
export class UpdateMailboxRequest {
  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  imapHost?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  imapPort?: number | null;

  @IsOptional()
  @IsString()
  imapUser?: string | null;

  @IsOptional()
  @IsString()
  imapPass?: string | null;

  @IsOptional()
  @IsBoolean()
  imapTls?: boolean | null;

  @IsOptional()
  @IsString()
  encryption?: string;

  @IsOptional()
  @IsString()
  imapFolder?: string | null;

  /**
   * Seconds between reads, from 30 to 3600. The app sends it only when it changes, so a mailbox saved
   * earlier with a value outside that range can still be edited without touching it.
   */
  @IsOptional()
  @IsInt()
  @Min(30)
  @Max(3600)
  pollInterval?: number | null;

  @IsOptional()
  @IsString()
  addressMode?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  acceptedAddresses?: string[];

  /** `{ muted: 'all' | TicketCustomerNotice[] }`: for new tickets only. */
  @IsOptional()
  @IsObject()
  customerNotices?: { muted: unknown };

  /**
   * With `customerNotices`: also hand the new choice to the mailbox's open tickets (closed ones
   * never change). Ignored when `customerNotices` does not change.
   */
  @IsOptional()
  @IsBoolean()
  applyToOpenTickets?: boolean;

  /** ISO instant, at most a few minutes ahead of the server; null reads everything in the folder; absent keeps it. */
  @IsOptional()
  @IsISO8601()
  readFrom?: string | null;

  @IsOptional()
  @IsString()
  postProcessAction?: string;

  @IsOptional()
  @IsString()
  postProcessFolder?: string | null;

  @IsOptional()
  @IsString()
  sendMode?: string;

  @IsOptional()
  @IsString()
  smtpHost?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  smtpPort?: number | null;

  @IsOptional()
  @IsString()
  smtpUser?: string | null;

  @IsOptional()
  @IsString()
  smtpPass?: string | null;

  @IsOptional()
  @IsString()
  smtpEncryption?: string | null;

  @IsOptional()
  @IsString()
  fromName?: string | null;

  /** The address replies go out as, through its own server; null or its own address: its own */
  @IsOptional()
  @IsString()
  fromAddress?: string | null;

  @IsOptional()
  @IsBoolean()
  replyFromAlias?: boolean;

  /** Save a copy of what it sends in its Sent folder. */
  @IsOptional()
  @IsBoolean()
  saveSentCopy?: boolean;

  /** The folder the copies go to; null or empty detects the one the server marks as Sent. Never the folder it reads. */
  @IsOptional()
  @IsString()
  sentFolder?: string | null;
}

/**
 * Resuming a paused mailbox: from when to read again (ISO instant), null for everything, absent to keep it.
 * `sincePaused: true` lets the server pick it: the earlier of the pause and the last good poll, so
 * nothing that arrived just before the pause is lost; it wins over `readFrom`.
 */
export class ResumeMailboxRequest {
  @IsOptional()
  @IsISO8601()
  readFrom?: string | null;

  @IsOptional()
  @IsBoolean()
  sincePaused?: boolean;
}

/** A test of how a mailbox sends: the settings as typed, with the mailbox when it is saved already. */
export class TestMailboxSenderRequest {
  @IsOptional()
  @IsString()
  mailboxId?: string;

  @IsString()
  sendMode!: string;

  @IsOptional()
  @IsString()
  smtpHost?: string;

  // Out of range it would reach the mail library as a raw socket error
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  smtpPort?: number;

  @IsOptional()
  @IsString()
  smtpUser?: string;

  @IsOptional()
  @IsString()
  smtpPass?: string;

  @IsOptional()
  @IsString()
  smtpEncryption?: string;

  @IsOptional()
  @IsString()
  imapHost?: string;

  @IsOptional()
  @IsString()
  imapUser?: string;
}
