import { TicketAiResult } from '../entities/ticket-ai-result';

export interface TicketAiResultRepository {
  create(result: TicketAiResult): Promise<void>;
  update(result: TicketAiResult): Promise<void>;
  delete(id: string): Promise<void>;
  findById(id: string): Promise<TicketAiResult | null>;
  /** The results of a ticket's description (no comment's), newest first. */
  findByTicket(ticketId: string): Promise<TicketAiResult[]>;
  /** Drops the description results made from any other text than the one given. */
  deleteStale(ticketId: string, sourceHash: string): Promise<void>;
}
