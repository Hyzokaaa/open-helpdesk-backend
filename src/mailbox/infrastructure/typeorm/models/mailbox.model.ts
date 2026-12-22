import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { WorkspaceModel } from '../../../../workspace/infrastructure/typeorm/models/workspace.model';

@Entity('mailboxes')
@Index('IDX_mailboxes_workspace', ['workspaceId'])
export class MailboxModel {
  @PrimaryColumn()
  id!: string;

  @Column()
  address!: string;

  @ManyToOne(() => WorkspaceModel, { onDelete: 'CASCADE', nullable: true })
  workspace!: WorkspaceModel | null;

  @Column({ nullable: true })
  workspaceId!: string | null;

  @Column({ default: true })
  isActive!: boolean;

  @Column({ default: 'imap' })
  type!: string;

  @Column({ type: 'varchar', nullable: true })
  imapHost!: string | null;

  @Column({ type: 'int', nullable: true })
  imapPort!: number | null;

  @Column({ type: 'varchar', nullable: true })
  imapUser!: string | null;

  @Column({ type: 'varchar', nullable: true })
  imapPass!: string | null;

  @Column({ type: 'boolean', nullable: true })
  imapTls!: boolean | null;

  @Column({ type: 'varchar', default: 'tls' })
  encryption!: string;

  @Column({ type: 'varchar', nullable: true, default: 'INBOX' })
  imapFolder!: string | null;

  @Column({ type: 'int', nullable: true, default: 300 })
  pollInterval!: number | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastSyncAt!: Date | null;

  @Column({ type: 'int', nullable: true })
  lastSyncDuration!: number | null;

  @Column({ type: 'varchar', nullable: true })
  lastError!: string | null;

  @Column({ type: 'varchar', default: 'address' })
  addressMode!: string;

  @Column({ type: 'jsonb', default: '[]' })
  acceptedAddresses!: string[];

  /** What the customers of its new tickets do not get (CustomerNotices, without setBy). */
  // An object, as customFields: TypeORM deep-compares a jsonb default with the table's, so a string would always differ
  @Column({ type: 'jsonb', default: { muted: [] } })
  customerNotices!: Record<string, unknown>;

  /** Mail that arrived before this moment is never read; null reads everything. */
  @Column({ type: 'timestamptz', nullable: true })
  readFrom!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  pausedAt!: Date | null;

  @Column({ type: 'varchar', default: 'none' })
  postProcessAction!: string;

  @Column({ type: 'varchar', nullable: true })
  postProcessFolder!: string | null;

  @Column({ type: 'varchar', default: 'workspace' })
  sendMode!: string;

  @Column({ type: 'varchar', nullable: true })
  smtpHost!: string | null;

  @Column({ type: 'int', nullable: true })
  smtpPort!: number | null;

  @Column({ type: 'varchar', nullable: true })
  smtpUser!: string | null;

  /** Encrypted like the IMAP password; empty takes the IMAP one. */
  @Column({ type: 'text', nullable: true })
  smtpPass!: string | null;

  @Column({ type: 'varchar', nullable: true })
  smtpEncryption!: string | null;

  @Column({ type: 'varchar', nullable: true })
  fromName!: string | null;

  /** The address it sends as when not its own; null: its own address. */
  @Column({ type: 'varchar', nullable: true })
  fromAddress!: string | null;

  @Column({ type: 'text', nullable: true })
  lastSendError!: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastSendErrorAt!: Date | null;

  @Column({ default: false })
  catchAllRemoved!: boolean;

  @Column({ default: true })
  replyFromAlias!: boolean;

  /** Saves what it sends in its Sent folder (IMAP APPEND). Existing mailboxes: off until turned on. */
  @Column({ default: false })
  saveSentCopy!: boolean;

  /** The folder the copies go to; null detects the one the server marks as Sent. */
  @Column({ type: 'varchar', nullable: true })
  sentFolder!: string | null;

  @Column({ type: 'text', nullable: true })
  lastSentCopyError!: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastSentCopyErrorAt!: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
