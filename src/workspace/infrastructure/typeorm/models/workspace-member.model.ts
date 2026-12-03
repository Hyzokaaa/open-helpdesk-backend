import { EmailsDisabledReason } from '../../../domain/entities/workspace-member';
import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryColumn,
  Unique,
} from 'typeorm';
import { WorkspaceModel } from './workspace.model';
import { UserModel } from '../../../../user/infrastructure/typeorm/models/user.model';
import { OrganizationModel } from '../../../../organization/infrastructure/typeorm/models/organization.model';

@Entity('workspace_members')
@Unique(['workspaceId', 'userId'])
export class WorkspaceMemberModel {
  @PrimaryColumn()
  id!: string;

  @ManyToOne(() => WorkspaceModel, { onDelete: 'CASCADE' })
  workspace!: WorkspaceModel;

  @Column()
  workspaceId!: string;

  @ManyToOne(() => UserModel)
  user!: UserModel;

  @Column()
  userId!: string;

  @Column()
  role!: string;

  @ManyToOne(() => OrganizationModel, { nullable: true, onDelete: 'SET NULL' })
  organization!: OrganizationModel | null;

  @Column({ type: 'varchar', nullable: true })
  organizationId!: string | null;

  @Column({ default: false })
  emailsDisabled!: boolean;

  @Column({ type: 'jsonb', nullable: true, default: null })
  emailsDisabledReason!: EmailsDisabledReason | null;

  /** Suspended in this workspace: no access and no emails from it, until let back in. */
  @Column({ default: false })
  suspended!: boolean;

  /** TicketCustomerNotice values this workspace does not email them. */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  mutedCustomerNotices!: string[];

  @Column({ type: 'text', nullable: true })
  notes!: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
