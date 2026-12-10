import { AiModelPrice } from '../../src/ai/domain/entities/ai-model-price';
import { AiProvider } from '../../src/ai/domain/enums/ai-provider.enum';
import { AiModelPriceRepository } from '../../src/ai/domain/repositories/ai-model-price.repository';

export class MockAiModelPriceRepository implements AiModelPriceRepository {
  prices: AiModelPrice[] = [];

  async findByModel(provider: AiProvider, model: string): Promise<AiModelPrice | null> {
    return this.prices.find((p) => p.provider === provider && p.model === model) ?? null;
  }

  async save(price: AiModelPrice): Promise<void> {
    this.prices = [...this.prices.filter((p) => p.getId() !== price.getId()), price];
  }

  async delete(id: string): Promise<void> {
    this.prices = this.prices.filter((p) => p.getId() !== id);
  }
}
