import {
  IsArray,
  IsBoolean,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class CreateMailboxRequest {
  @IsString()
  @IsNotEmpty()
  address!: string;

  @IsString()
  @IsNotEmpty()
  imapHost!: string;

  @IsInt()
  @Min(1)
  @Max(65535)
  imapPort!: number;

  @IsString()
  @IsNotEmpty()
  imapUser!: string;

  @IsString()
  @IsNotEmpty()
  imapPass!: string;

  @IsOptional()
  @IsBoolean()
  imapTls?: boolean;

  @IsOptional()
  @IsString()
  encryption?: string;

  @IsOptional()
  @IsString()
  imapFolder?: string;

  /** Seconds between reads, from 30 to 3600. */
  @IsOptional()
  @IsInt()
  @Min(30)
  @Max(3600)
  pollInterval?: number;

  @IsOptional()
  @IsString()
  addressMode?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  acceptedAddresses?: string[];

  /** `{ muted: 'all' | TicketCustomerNotice[] }`; the kinds are checked by the domain. */
  @IsOptional()
  @IsObject()
  customerNotices?: { muted: unknown };

  /** ISO instant, at most a few minutes ahead of the server; null or absent reads everything in the folder. */
  @IsOptional()
  @IsISO8601()
  readFrom?: string | null;

  @IsOptional()
  @IsBoolean()
  startPaused?: boolean;

  @IsOptional()
  @IsString()
  postProcessAction?: string;

  @IsOptional()
  @IsString()
  postProcessFolder?: string | null;

  // How it sends, as in an edit: saved with the mailbox, so its first tickets already reply this way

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

  /** Empty or absent takes the IMAP password, only when SMTP is on the same server. */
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

  /** Save a copy of what it sends in its Sent folder. Absent: on unless it sends as the workspace or its provider already keeps one (defaultSaveSentCopy). */
  @IsOptional()
  @IsBoolean()
  saveSentCopy?: boolean;

  /** The folder the copies go to; null or empty detects the one the server marks as Sent. Never the folder it reads. */
  @IsOptional()
  @IsString()
  sentFolder?: string | null;
}
