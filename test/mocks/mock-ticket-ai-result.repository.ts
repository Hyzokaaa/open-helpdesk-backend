import { TicketAiResult } from '../../src/ticket/domain/entities/ticket-ai-result';
import { TicketAiResultRepository } from '../../src/ticket/domain/repositories/ticket-ai-result.repository';

export class MockTicketAiResultRepository implements TicketAiResultRepository {
  results: TicketAiResult[] = [];

  async create(result: TicketAiResult): Promise<void> {
    this.results.push(result);
  }

  async update(result: TicketAiResult): Promise<void> {
    this.results = this.results.map((r) => (r.getId() === result.getId() ? result : r));
  }

  async delete(id: string): Promise<void> {
    this.results = this.results.filter((r) => r.getId() !== id);
  }

  async findById(id: string): Promise<TicketAiResult | null> {
    return this.results.find((r) => r.getId() === id) ?? null;
  }

  async findByTicket(ticketId: string): Promise<TicketAiResult[]> {
    return this.results.filter((r) => r.ticketId === ticketId && r.commentId === null).reverse();
  }

  async deleteStale(ticketId: string, sourceHash: string): Promise<void> {
    this.results = this.results.filter((r) => r.ticketId !== ticketId || r.commentId !== null || r.sourceHash === sourceHash);
  }
}
