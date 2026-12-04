import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('system_email_delivery_settings')
export class SystemEmailDeliverySettingsModel {
  @PrimaryColumn()
  id!: string;

  @Column({ type: 'boolean', default: true })
  checkRecipientDomain!: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
