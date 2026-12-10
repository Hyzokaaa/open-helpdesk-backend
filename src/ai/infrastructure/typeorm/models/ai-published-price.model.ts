import { Column, Entity, PrimaryColumn } from 'typeorm';
import { AiPriceRates } from '../../../domain/ai-price';

/** Postgres returns numerics as strings; prices are read as numbers. */
const price = { to: (value: number | null) => value, from: (value: string | null) => (value === null ? null : Number(value)) };

/** A published price in use, USD per million tokens. Replaced whole with each list. */
@Entity('ai_published_prices')
export class AiPublishedPriceModel {
  @PrimaryColumn()
  provider!: string;

  @PrimaryColumn()
  model!: string;

  @Column({ type: 'numeric', precision: 18, scale: 6, transformer: price })
  input!: number;

  @Column({ type: 'numeric', precision: 18, scale: 6, transformer: price })
  output!: number;

  @Column({ type: 'numeric', precision: 18, scale: 6, nullable: true, transformer: price })
  cacheRead!: number | null;

  @Column({ type: 'numeric', precision: 18, scale: 6, nullable: true, transformer: price })
  cacheWrite!: number | null;

  /** Higher prices for long prompts. */
  @Column({ type: 'jsonb', nullable: true })
  tiers!: (AiPriceRates & { abovePromptTokens: number })[] | null;

  /** The date of the list it came from. */
  @Column({ type: 'varchar', length: 10 })
  listVersion!: string;
}
