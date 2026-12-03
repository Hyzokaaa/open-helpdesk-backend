import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('system_interface_settings')
export class SystemInterfaceSettingsModel {
  @PrimaryColumn()
  id!: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  ticketOpenMode!: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
