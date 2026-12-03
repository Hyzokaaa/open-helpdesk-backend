import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('system_language_settings')
export class SystemLanguageSettingsModel {
  @PrimaryColumn()
  id!: string;

  @Column({ type: 'varchar', length: 10, nullable: true })
  defaultLanguage!: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
