import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/** The installation's single row: how long deleted items are kept. */
@Entity('deleted_items_settings')
export class DeletedItemsSettingsModel {
  @PrimaryColumn()
  id!: string;

  /** Days a deleted ticket, project, department or organization is kept; null keeps it until restored */
  @Column({ type: 'int', nullable: true })
  retentionDays!: number | null;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
