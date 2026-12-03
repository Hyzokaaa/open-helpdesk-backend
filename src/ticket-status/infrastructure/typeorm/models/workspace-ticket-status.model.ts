import { Column, CreateDateColumn, Entity, Index, ManyToOne, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import { WorkspaceModel } from '../../../../workspace/infrastructure/typeorm/models/workspace.model';

@Entity('ticket_statuses')
@Index('IDX_ticket_statuses_workspace_position', ['workspaceId', 'position'])
// One default status per behaviour in a workspace
@Index('IDX_ticket_statuses_workspace_default_behaviour', ['workspaceId', 'behaviour'], { unique: true, where: '"isDefault"' })
export class WorkspaceTicketStatusModel {
  @PrimaryColumn()
  id!: string;

  @ManyToOne(() => WorkspaceModel, { onDelete: 'CASCADE' })
  workspace!: WorkspaceModel;

  @Column()
  workspaceId!: string;

  /** TicketStatus; fixed once created. */
  @Column({ type: 'varchar', length: 20 })
  behaviour!: string;

  @Column({ type: 'varchar', length: 48 })
  name!: string;

  /** The language the name is written in. */
  @Column({ type: 'varchar', length: 10, nullable: true })
  nameLanguage!: string | null;

  /** The name in other languages, by language code; empty for one an admin wrote. */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  translations!: Record<string, string>;

  @Column({ type: 'varchar', length: 20 })
  color!: string;

  @Column({ type: 'int' })
  position!: number;

  @Column({ default: false })
  isDefault!: boolean;

  @Column({ default: true })
  isActive!: boolean;

  @Column({ default: false })
  isSystem!: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
