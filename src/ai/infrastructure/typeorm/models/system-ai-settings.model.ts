import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('system_ai_settings')
export class SystemAiSettingsModel {
  @PrimaryColumn()
  id!: string;

  @Column()
  provider!: string;

  @Column({ type: 'varchar', nullable: true })
  baseUrl!: string | null;

  @Column()
  model!: string;

  /** Encrypted with SECRETS_ENCRYPTION_KEY. */
  @Column({ type: 'text', nullable: true })
  apiKey!: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
