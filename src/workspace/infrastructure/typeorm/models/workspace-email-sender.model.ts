import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { WorkspaceModel } from './workspace.model';
import { MailboxModel } from '../../../../mailbox/infrastructure/typeorm/models/mailbox.model';

@Entity('workspace_email_senders')
export class WorkspaceEmailSenderModel {
  @PrimaryColumn()
  id!: string;

  @Column({ unique: true })
  workspaceId!: string;

  @OneToOne(() => WorkspaceModel, { onDelete: 'CASCADE' })
  @JoinColumn()
  workspace!: WorkspaceModel;

  @Column()
  smtpHost!: string;

  @Column({ type: 'int' })
  smtpPort!: number;

  @Column()
  smtpUser!: string;

  @Column()
  smtpPass!: string;

  @Column()
  smtpFrom!: string;

  @Column({ default: 'tls' })
  encryption!: string;

  @Column({ type: 'varchar', nullable: true })
  fromName!: string | null;

  @Column({ type: 'varchar', nullable: true })
  fromEmail!: string | null;

  /**
   * The workspace mailbox it sends as (with that mailbox's server); null: the server above. Deleting
   * the mailbox turns the sender into a copy of its server first (DeleteMailbox); SET NULL only
   * keeps the row should a mailbox go some other way.
   */
  @ManyToOne(() => MailboxModel, { nullable: true, onDelete: 'SET NULL' })
  mailbox!: MailboxModel | null;

  @Column({ type: 'varchar', nullable: true })
  mailboxId!: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
