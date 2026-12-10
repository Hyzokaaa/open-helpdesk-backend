import { Column, CreateDateColumn, Entity, Index, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/** A price an administrator set for one model, USD per million tokens. */
@Entity('ai_model_prices')
@Index(['provider', 'model'], { unique: true })
export class AiModelPriceModel {
  @PrimaryColumn()
  id!: string;

  @Column()
  provider!: string;

  @Column()
  model!: string;

  @Column({ type: 'numeric', precision: 18, scale: 6 })
  input!: string;

  @Column({ type: 'numeric', precision: 18, scale: 6 })
  output!: string;

  @Column({ type: 'numeric', precision: 18, scale: 6, nullable: true })
  cacheRead!: string | null;

  @Column({ type: 'numeric', precision: 18, scale: 6, nullable: true })
  cacheWrite!: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
