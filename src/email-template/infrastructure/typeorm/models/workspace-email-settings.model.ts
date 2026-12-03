import { Column, Entity, JoinColumn, OneToOne, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import { WorkspaceModel } from '../../../../workspace/infrastructure/typeorm/models/workspace.model';

/** A workspace's footer for customer emails, and which of its addresses use their own texts. */
@Entity('workspace_email_settings')
export class WorkspaceEmailSettingsModel {
  @PrimaryColumn()
  workspaceId!: string;

  @OneToOne(() => WorkspaceModel, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspaceId' })
  workspace!: WorkspaceModel;

  @Column({ type: 'varchar', length: 200, nullable: true })
  phone!: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  website!: string | null;

  /** The hours line by language. */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  hours!: Record<string, string>;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  mailboxesWithOwnTemplates!: string[];

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
