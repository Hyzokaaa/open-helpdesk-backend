import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  JoinTable,
  ManyToMany,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { UserModel } from '../../../../user/infrastructure/typeorm/models/user.model';
import { TicketAssigneeModel } from './ticket-assignee.model';
import { WorkspaceModel } from '../../../../workspace/infrastructure/typeorm/models/workspace.model';
import { TagModel } from '../../../../tag/infrastructure/typeorm/models/tag.model';
import { DepartmentModel } from '../../../../department/infrastructure/typeorm/models/department.model';
import { OrganizationModel } from '../../../../organization/infrastructure/typeorm/models/organization.model';
import { ProjectModel } from '../../../../project/infrastructure/typeorm/models/project.model';
import { TicketCategoryModel } from '../../../../project/infrastructure/typeorm/models/ticket-category.model';
import { WorkspaceTicketStatusModel } from '../../../../ticket-status/infrastructure/typeorm/models/workspace-ticket-status.model';

@Entity('tickets')
@Index('IDX_tickets_workspace_number', ['workspaceId', 'ticketNumber'], {
  unique: true,
})
@Index('IDX_tickets_workspace_created_at', ['workspaceId', 'createdAt'])
@Index('IDX_tickets_workspace_last_activity', ['workspaceId', 'lastActivityAt'])
@Index('IDX_tickets_workspace_reference', ['workspaceId', 'reference'], { unique: true })
@Index('IDX_tickets_workspace_status', ['workspaceId', 'status'])
@Index('IDX_tickets_workspace_status_id', ['workspaceId', 'statusId'])
export class TicketModel {
  @PrimaryColumn()
  id!: string;

  @Column()
  name!: string;

  @Column('text')
  description!: string;

  @Column()
  priority!: string;

  /** The behaviour of its status (TicketStatus), copied from it so filters and reports keep their index. */
  @Column()
  status!: string;

  // NO ACTION, not RESTRICT: a status in use cannot be deleted either way, but the check waits for
  // the end of the statement, so purging a workspace (which cascades to its tickets and its
  // statuses) does not depend on which cascade runs first
  @ManyToOne(() => WorkspaceTicketStatusModel, { onDelete: 'NO ACTION' })
  @JoinColumn({ name: 'statusId' })
  ticketStatus!: WorkspaceTicketStatusModel;

  @Column()
  statusId!: string;

  @ManyToOne(() => TicketCategoryModel, { nullable: true, onDelete: 'SET NULL' })
  category!: TicketCategoryModel | null;

  @Column({ type: 'varchar', nullable: true })
  categoryId!: string | null;

  @ManyToOne(() => WorkspaceModel, { onDelete: 'CASCADE' })
  workspace!: WorkspaceModel;

  @Column()
  workspaceId!: string;

  @ManyToOne(() => UserModel)
  reporter!: UserModel;

  @Column()
  reporterId!: string;

  /** Agents and teams it is assigned to; written by the repository, not by cascade. */
  @OneToMany(() => TicketAssigneeModel, (assignee) => assignee.ticket)
  assignees!: TicketAssigneeModel[];

  @Column({ type: 'timestamptz', nullable: true })
  firstResponseAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  resolvedAt!: Date | null;

  @Column({ type: 'varchar', nullable: true })
  resolvedById!: string | null;

  @Column({ default: 0 })
  ticketNumber!: number;

  /**
   * The reference people see (TK-000042, ACME-7QX4M2K), fixed when the ticket is created: a later
   * change of the workspace format applies to new tickets only, unless the workspace converts the
   * old ones on purpose. Unique within the workspace.
   */
  @Column({ type: 'varchar', length: 40, nullable: true })
  reference!: string | null;

  @Column({ type: 'jsonb', default: {} })
  customFields!: Record<string, unknown>;

  /** The emails its customer side does not get (CustomerNotices), copied when it was created. */
  // An object, as customFields: TypeORM deep-compares a jsonb default with the table's, so a string would always differ
  @Column({ type: 'jsonb', default: { muted: [] } })
  customerNotices!: Record<string, unknown>;

  /** What the team does not hear of it (TeamNotices): the events and the ways that are off. */
  @Column({ type: 'jsonb', default: { muted: [], mutedChannels: [] } })
  teamNotices!: Record<string, unknown>;

  @Column({ type: 'varchar', nullable: true })
  discardReason!: string | null;

  @Column({ default: false })
  firstResponseBreached!: boolean;

  @Column({ default: false })
  resolutionBreached!: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  slaPausedAt!: Date | null;

  @Column({ type: 'integer', default: 0 })
  slaPausedSeconds!: number;

  @Column({ default: false })
  excludedFromMetrics!: boolean;

  @ManyToOne(() => UserModel, { nullable: true })
  registeredBy!: UserModel | null;

  @Column({ type: 'varchar', default: 'ui' })
  source!: string;

  @Column({ type: 'varchar', nullable: true })
  registeredById!: string | null;

  @Column({ type: 'varchar', nullable: true })
  mailboxId!: string | null;

  @Column({ type: 'varchar', nullable: true })
  receivedAddress!: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  originDate!: Date | null;

  @ManyToOne(() => DepartmentModel, { nullable: true })
  department!: DepartmentModel | null;

  @Column({ type: 'varchar', nullable: true })
  departmentId!: string | null;

  @ManyToOne(() => ProjectModel, { nullable: true, onDelete: 'SET NULL' })
  project!: ProjectModel | null;

  @Column({ type: 'varchar', nullable: true })
  projectId!: string | null;

  @ManyToOne(() => OrganizationModel, { nullable: true, onDelete: 'SET NULL' })
  organization!: OrganizationModel | null;

  @Column({ type: 'varchar', nullable: true })
  organizationId!: string | null;

  @ManyToMany(() => TagModel)
  @JoinTable({ name: 'ticket_tag' })
  tags!: TagModel[];

  @Column({ type: 'timestamptz', nullable: true })
  descriptionEditedAt!: Date | null;

  /** The first time it was resolved; resolvedAt is the current resolution and empties on reopen. */
  @Column({ type: 'timestamptz', nullable: true })
  firstResolvedAt!: Date | null;

  @Column({ default: 0 })
  reopenCount!: number;

  /** The last reopen: who, when, why and who had resolved it (TicketReopen). */
  @Column({ type: 'jsonb', nullable: true })
  lastReopen!: Record<string, unknown> | null;

  /** The closed ticket this one follows up (the customer wrote to it after the reopen window). */
  @Column({ type: 'varchar', nullable: true })
  followUpOfId!: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;

  /**
   * When a person last did something on the ticket (it was opened, answered, edited, moved…), as
   * its history records it: what a list sorted by "last updated" means. The ticket's own saves
   * never write it, so an internal write (an AI cache, a flag) leaves it alone; the history moves it
   * (`TicketLastActivitySubscriber`).
   */
  @Column({ type: 'timestamptz', default: () => 'now()', update: false })
  lastActivityAt!: Date;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt!: Date | null;
}
