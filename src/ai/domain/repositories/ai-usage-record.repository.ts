import { AiUsageRecord } from '../entities/ai-usage-record';
import { AiUsageFilter, AiUsageReport } from '../ai-usage-report';

export interface AiUsageRecordRepository {
  create(record: AiUsageRecord): Promise<void>;
  /** The calls of a period, grouped, filtered, sorted and paged, with the totals of all that match. */
  summarize(filter: AiUsageFilter): Promise<AiUsageReport>;
}
