import { Column, CreateDateColumn, Entity, Index, ManyToOne, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import { TicketModel } from './ticket.model';
import { UserModel } from '../../../../user/infrastructure/typeorm/models/user.model';
import { WorkspaceModel } from '../../../../workspace/infrastructure/typeorm/models/workspace.model';
import { CommentModel } from '../../../../comment/infrastructure/typeorm/models/comment.model';
import { TicketAiResultKind } from '../../../domain/enums/ticket-ai-result-kind.enum';

@Entity('ticket_ai_results')
@Index(['ticketId', 'commentId'])
export class TicketAiResultModel {
  @PrimaryColumn()
  id!: string;

  @ManyToOne(() => WorkspaceModel, { onDelete: 'CASCADE' })
  workspace!: WorkspaceModel;

  @Column()
  workspaceId!: string;

  @ManyToOne(() => TicketModel, { onDelete: 'CASCADE' })
  ticket!: TicketModel;

  @Column()
  ticketId!: string;

  @ManyToOne(() => CommentModel, { onDelete: 'CASCADE', nullable: true })
  comment!: CommentModel | null;

  @Column({ type: 'varchar', nullable: true })
  commentId!: string | null;

  @ManyToOne(() => UserModel, { onDelete: 'CASCADE', nullable: true })
  user!: UserModel | null;

  @Column({ type: 'varchar', nullable: true })
  userId!: string | null;

  @Column({ type: 'varchar', length: 20 })
  kind!: TicketAiResultKind;

  @Column({ type: 'varchar', length: 35, nullable: true })
  language!: string | null;

  @Column({ type: 'varchar', length: 64 })
  sourceHash!: string;

  @Column('text')
  result!: string;

  @Column({ default: false })
  shared!: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
