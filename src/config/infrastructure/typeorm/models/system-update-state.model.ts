import { Column, CreateDateColumn, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('system_update_state')
export class SystemUpdateStateModel {
  @PrimaryColumn()
  id!: string;

  @Column({ type: 'varchar', nullable: true })
  runningVersion!: string | null;

  @Column({ type: 'varchar', nullable: true })
  announcedVersion!: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  announcedAt!: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
