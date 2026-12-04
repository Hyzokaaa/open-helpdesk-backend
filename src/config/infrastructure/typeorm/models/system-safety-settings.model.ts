import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('system_safety_settings')
export class SystemSafetySettingsModel {
  @PrimaryColumn()
  id!: string;

  @Column({ type: 'varchar', length: 20, default: 'quiet' })
  mailWhileSuspended!: string;

  @Column({ default: true })
  abuseAlertsEnabled!: boolean;

  @Column({ type: 'int', default: 60 })
  abuseTicketsPerHour!: number;

  @Column({ type: 'int', default: 100 })
  abuseCustomerEmailsPerHour!: number;

  @Column({ type: 'int', default: 30 })
  abuseNewWorkspaceTicketsPerHour!: number;

  @Column({ type: 'int', default: 50 })
  abuseNewWorkspaceCustomerEmailsPerHour!: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
