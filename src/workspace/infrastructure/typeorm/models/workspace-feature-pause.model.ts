import { Column, Entity, Index, ManyToOne, PrimaryColumn } from 'typeorm';
import { WorkspaceModel } from './workspace.model';

/** When a workspace did not have a feature it had set up (WorkspaceFeaturePause). */
@Entity('workspace_feature_pauses')
@Index('UQ_workspace_feature_pauses_open', ['workspaceId', 'feature'], { unique: true, where: '"endedAt" IS NULL' })
@Index('IDX_workspace_feature_pauses_workspace', ['workspaceId', 'feature', 'startedAt'])
export class WorkspaceFeaturePauseModel {
  @PrimaryColumn()
  id!: string;

  @ManyToOne(() => WorkspaceModel, { onDelete: 'CASCADE' })
  workspace!: WorkspaceModel;

  @Column()
  workspaceId!: string;

  @Column()
  feature!: string;

  @Column({ type: 'timestamptz' })
  startedAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  endedAt!: Date | null;
}
