import { Query } from '../../../shared/domain/query';
import { PaginatedResult } from '../../../shared/domain/paginated-result';
import { DomainValidationError } from '../../../shared/domain/errors';
import { isAiProvider } from '../../domain/enums/ai-provider.enum';
import { AiPriceListRow, AiPriceListSortField, AiPublishedPriceRepository } from '../../domain/repositories/ai-published-price.repository';

interface Props {
  provider?: string;
  search?: string;
  sortBy?: string;
  sortOrder?: string;
  page: number;
  limit: number;
}

/** Every priced model, published or set here, to browse and adjust in Administration. */
export class ListAiPricesQuery implements Query<Props, PaginatedResult<AiPriceListRow>> {
  constructor(private readonly prices: AiPublishedPriceRepository) {}

  async execute(props: Props): Promise<PaginatedResult<AiPriceListRow>> {
    if (props.provider && !isAiProvider(props.provider)) throw new DomainValidationError('Unknown AI provider', 'ai-unknown-provider');
    const sortBy = (Object.values(AiPriceListSortField) as string[]).includes(props.sortBy ?? '')
      ? (props.sortBy as AiPriceListSortField)
      : AiPriceListSortField.MODEL;
    return this.prices.list({
      provider: props.provider || undefined,
      search: props.search?.trim() || undefined,
      sortBy,
      sortOrder: props.sortOrder === 'desc' ? 'desc' : 'asc',
      page: Math.max(1, props.page),
      limit: Math.min(100, Math.max(1, props.limit)),
    });
  }
}
