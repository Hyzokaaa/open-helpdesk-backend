import { AiModelPrice } from '../entities/ai-model-price';
import { AiProvider } from '../enums/ai-provider.enum';

export interface AiModelPriceRepository {
  findByModel(provider: AiProvider, model: string): Promise<AiModelPrice | null>;
  save(price: AiModelPrice): Promise<void>;
  delete(id: string): Promise<void>;
}
