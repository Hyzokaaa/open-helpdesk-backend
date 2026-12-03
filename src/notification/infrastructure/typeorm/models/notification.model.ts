import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { UserModel } from '../../../../user/infrastructure/typeorm/models/user.model';
import { WorkspaceModel } from '../../../../workspace/infrastructure/typeorm/models/workspace.model';

@Entity('notifications')
@Index(['userId', 'isRead'])
@Index(['userId', 'workspaceId', 'isRead'])
export class NotificationModel {
  @PrimaryColumn()
  id!: string;

  @ManyToOne(() => UserModel)
  user!: UserModel;

  @Column()
  userId!: string;

  @Column()
  type!: string;

  @Column()
  title!: string;

  @Column({ type: 'varchar', nullable: true })
  ticketId!: string | null;

  @Column()
  workspaceSlug!: string;

  /** Found by id, so a workspace that changes its slug keeps its notifications and their links. */
  @ManyToOne(() => WorkspaceModel, { nullable: true, onDelete: 'CASCADE' })
  workspace!: WorkspaceModel | null;

  @Column({ type: 'varchar', nullable: true })
  workspaceId!: string | null;

  @Column({ type: 'varchar', nullable: true })
  link!: string | null;

  @Column({ default: false })
  isRead!: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
