import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/** The installation's single row: whether published AI prices are downloaded daily, and which list is in use. */
@Entity('ai_price_catalog_settings')
export class AiPriceCatalogSettingsModel {
  @PrimaryColumn()
  id!: string;

  @Column({ default: false })
  autoRefresh!: boolean;

  /** The date of the list in use. */
  @Column({ type: 'varchar', length: 10, nullable: true })
  listVersion!: string | null;

  /** `release` or `downloaded`. */
  @Column({ type: 'varchar', length: 20, nullable: true })
  origin!: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  fetchedAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastAttemptAt!: Date | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  lastError!: string | null;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
