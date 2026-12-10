import { Column, CreateDateColumn, Entity, Index, ManyToOne, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import { UserModel } from '../../../../user/infrastructure/typeorm/models/user.model';

@Entity('table_layouts')
@Index(['userId', 'tableKey'], { unique: true })
export class TableLayoutModel {
  @PrimaryColumn()
  id!: string;

  @ManyToOne(() => UserModel, { onDelete: 'CASCADE' })
  user!: UserModel;

  @Column()
  userId!: string;

  @Column({ type: 'varchar', length: 80 })
  tableKey!: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  order!: string[];

  @Column({ type: 'jsonb', default: () => "'{}'" })
  widths!: Record<string, number>;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  hidden!: string[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
