import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { WorkspaceModel } from '../../../../workspace/infrastructure/typeorm/models/workspace.model';

@Entity('organizations')
@Index('IDX_organizations_workspace', ['workspaceId'])
@Index('UQ_organizations_workspace_reference', ['workspaceId', 'reference'], {
  unique: true,
  where: '"reference" IS NOT NULL AND "deletedAt" IS NULL',
})
export class OrganizationModel {
  @PrimaryColumn()
  id!: string;

  @Column()
  name!: string;

  @Column({ type: 'varchar', nullable: true })
  description!: string | null;

  @Column({ type: 'text', nullable: true })
  notes!: string | null;

  @Column({ type: 'varchar', nullable: true })
  logo!: string | null;

  /** A square image (storage key). */
  @Column({ type: 'varchar', nullable: true })
  icon!: string | null;

  @Column({ type: 'jsonb', default: [] })
  domains!: string[];

  /** Stored in upper case, so the unique index is case-insensitive too. */
  @Column({ type: 'varchar', length: 10, nullable: true })
  reference!: string | null;

  @ManyToOne(() => WorkspaceModel, { onDelete: 'CASCADE' })
  workspace!: WorkspaceModel;

  @Column()
  workspaceId!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt!: Date | null;
}
