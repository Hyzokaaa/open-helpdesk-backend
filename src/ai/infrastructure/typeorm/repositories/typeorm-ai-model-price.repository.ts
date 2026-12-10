import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AiModelPrice } from '../../../domain/entities/ai-model-price';
import { AiProvider } from '../../../domain/enums/ai-provider.enum';
import { AiModelPriceRepository } from '../../../domain/repositories/ai-model-price.repository';
import { AiModelPriceModel } from '../models/ai-model-price.model';

const decimal = (value: string | null) => (value === null ? null : Number(value));

@Injectable()
export class TypeOrmAiModelPriceRepository implements AiModelPriceRepository {
  constructor(
    @InjectRepository(AiModelPriceModel)
    private readonly repository: Repository<AiModelPriceModel>,
  ) {}

  async findByModel(provider: AiProvider, model: string): Promise<AiModelPrice | null> {
    const row = await this.repository.findOneBy({ provider, model });
    return row ? this.toDomain(row) : null;
  }

  async save(price: AiModelPrice): Promise<void> {
    await this.repository.save({
      id: price.getId(),
      provider: price.provider,
      model: price.model,
      input: String(price.input),
      output: String(price.output),
      cacheRead: price.cacheRead === null ? null : String(price.cacheRead),
      cacheWrite: price.cacheWrite === null ? null : String(price.cacheWrite),
    });
  }

  async delete(id: string): Promise<void> {
    await this.repository.delete({ id });
  }

  private toDomain(row: AiModelPriceModel): AiModelPrice {
    return new AiModelPrice({
      id: row.id,
      provider: row.provider as AiProvider,
      model: row.model,
      input: Number(row.input),
      output: Number(row.output),
      cacheRead: decimal(row.cacheRead),
      cacheWrite: decimal(row.cacheWrite),
    });
  }
}
