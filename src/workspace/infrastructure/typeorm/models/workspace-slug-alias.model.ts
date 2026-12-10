import { Column, CreateDateColumn, Entity, Index, ManyToOne, PrimaryColumn } from 'typeorm';
import { WorkspaceModel } from './workspace.model';

/**
 * An address a workspace had before: old links (emails, the portal, a widget on a customer's site)
 * still lead to it, and no other workspace can take it. Kept for good.
 */
@Entity('workspace_slug_aliases')
export class WorkspaceSlugAliasModel {
  @PrimaryColumn()
  slug!: string;

  @ManyToOne(() => WorkspaceModel, { onDelete: 'CASCADE' })
  workspace!: WorkspaceModel;

  @Index()
  @Column()
  workspaceId!: string;

  /** When the workspace left this address: the latest one says when it last changed. */
  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
