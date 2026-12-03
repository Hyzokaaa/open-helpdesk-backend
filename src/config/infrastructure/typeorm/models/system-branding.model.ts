import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { AvatarStyle } from '../../../domain/enums/avatar-style.enum';

@Entity('system_branding')
export class SystemBrandingModel {
  @PrimaryColumn()
  id!: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  appName!: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  appSubtitle!: string | null;

  @Column({ type: 'varchar', nullable: true })
  logo!: string | null;

  @Column({ type: 'varchar', nullable: true })
  icon!: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  avatarStyle!: AvatarStyle | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
