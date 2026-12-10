import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm';

/** One AI call and its tokens. No foreign keys: a record outlives a deleted workspace or person, for billing. */
@Entity('ai_usage_records')
@Index(['workspaceId', 'occurredAt'])
@Index(['occurredAt'])
export class AiUsageRecordModel {
  @PrimaryColumn()
  id!: string;

  @Column()
  workspaceId!: string;

  @Column({ type: 'varchar', nullable: true })
  userId!: string | null;

  @Column()
  feature!: string;

  @Column()
  provider!: string;

  @Column()
  model!: string;

  @Column({ type: 'integer', default: 0 })
  inputTokens!: number;

  @Column({ type: 'integer', default: 0 })
  outputTokens!: number;

  @Column({ type: 'integer', default: 0 })
  cacheReadTokens!: number;

  @Column({ type: 'integer', default: 0 })
  cacheWriteTokens!: number;

  /** USD; null when no price was known. Postgres returns numerics as strings, which keeps them exact. */
  @Column({ type: 'numeric', precision: 24, scale: 12, nullable: true })
  cost!: string | null;

  @Column({ type: 'varchar', default: 'unknown' })
  costSource!: string;

  /** The prices applied, USD per million tokens. */
  @Column({ type: 'numeric', precision: 18, scale: 6, nullable: true })
  inputPrice!: string | null;

  @Column({ type: 'numeric', precision: 18, scale: 6, nullable: true })
  outputPrice!: string | null;

  @Column({ type: 'numeric', precision: 18, scale: 6, nullable: true })
  cacheReadPrice!: string | null;

  @Column({ type: 'numeric', precision: 18, scale: 6, nullable: true })
  cacheWritePrice!: string | null;

  @Column({ type: 'varchar', nullable: true })
  priceVersion!: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  occurredAt!: Date;
}
