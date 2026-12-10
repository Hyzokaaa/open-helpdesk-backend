import { Query } from '../../../shared/domain/query';
import { AiUsageReport } from '../../domain/ai-usage-report';
import { AiUsageRequest, SummarizeAiUsage } from '../../domain/services/ai-usage-summarize';

/** The installation's AI usage and cost for a month, for its administrators. */
export class GetSystemAiUsageQuery implements Query<AiUsageRequest, AiUsageReport> {
  constructor(private readonly summarize: SummarizeAiUsage) {}

  execute(request: AiUsageRequest): Promise<AiUsageReport> {
    return this.summarize.execute(request);
  }
}
