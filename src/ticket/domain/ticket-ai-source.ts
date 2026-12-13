import { createHash } from 'crypto';
import { TicketAiResult } from './entities/ticket-ai-result';

/** What a result remembers of the text it was made from: enough to know it changed, nothing of it. */
export function aiSourceHash(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/** Which results someone sees: their own and the shared ones, made from the text as it is now. */
export function visibleAiResults(results: TicketAiResult[], userId: string, sourceHash: string): TicketAiResult[] {
  return results.filter((r) => r.sourceHash === sourceHash && (r.shared || r.userId === userId));
}
