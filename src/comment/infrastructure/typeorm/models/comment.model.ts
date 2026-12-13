import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { TicketModel } from '../../../../ticket/infrastructure/typeorm/models/ticket.model';
import { UserModel } from '../../../../user/infrastructure/typeorm/models/user.model';

@Entity('comments')
export class CommentModel {
  @PrimaryColumn()
  id!: string;

  @Column('text')
  content!: string;

  @ManyToOne(() => TicketModel, { onDelete: 'CASCADE' })
  ticket!: TicketModel;

  @Column()
  ticketId!: string;

  @ManyToOne(() => UserModel)
  author!: UserModel | null;

  /** Null for an automatic message, which automatedBy then names. */
  @Column({ type: 'varchar', nullable: true })
  authorId!: string | null;

  @Column({ type: 'jsonb', nullable: true })
  automatedBy!: { ruleId: string; ruleName: string } | null;

  @Column('simple-array', { default: '' })
  mentionedUserIds!: string[];

  /** An internal note, for the team only. */
  @Column({ default: false })
  internal!: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  editedAt!: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
