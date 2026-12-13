import { PaginatedResult } from '../../src/shared/domain/paginated-result';
import { Ticket } from '../../src/ticket/domain/entities/ticket';
import { TicketFilters, TicketRepository } from '../../src/ticket/domain/repositories/ticket.repository';
import { CustomerNotices, followsMailbox } from '../../src/ticket/domain/customer-notices';
import { TeamNotices } from '../../src/ticket/domain/team-notices';
import { isClosedStatus } from '../../src/ticket/domain/ticket-status-behaviour';

export class MockTicketRepository implements TicketRepository {
  private tickets: Ticket[] = [];

  async create(ticket: Ticket): Promise<void> {
    this.tickets.push(ticket);
  }

  async findById(id: string): Promise<Ticket | null> {
    return this.tickets.find((t) => t.getId() === id) ?? null;
  }

  async findAll(
    workspaceId: string,
    _filters: TicketFilters,
    page: number,
    limit: number,
  ): Promise<PaginatedResult<Ticket>> {
    const items = this.tickets.filter((t) => t.workspaceId === workspaceId);
    return { items: items.slice((page - 1) * limit, page * limit), total: items.length, page, limit };
  }

  async update(ticket: Ticket): Promise<void> {
    const index = this.tickets.findIndex((t) => t.getId() === ticket.getId());
    if (index >= 0) this.tickets[index] = ticket;
  }

  async softDelete(id: string): Promise<void> {
    this.deleted.push(...this.tickets.filter((t) => t.getId() === id));
    this.tickets = this.tickets.filter((t) => t.getId() !== id);
  }

  private deleted: Ticket[] = [];

  async findByIdIncludingDeleted(id: string): Promise<Ticket | null> {
    return (await this.findById(id)) ?? this.deleted.find((t) => t.getId() === id) ?? null;
  }

  async findByReference(workspaceId: string, reference: string): Promise<Ticket | null> {
    return this.tickets.find((t) => t.workspaceId === workspaceId && t.reference === reference) ?? null;
  }

  async countByWorkspaceIdSince(workspaceId: string, since: Date): Promise<number> {
    return this.tickets.filter(
      (t) => t.workspaceId === workspaceId && t.createdAt && t.createdAt >= since,
    ).length;
  }

  async setCustomerNoticesOfOpenByMailbox(workspaceId: string, mailboxId: string, notices: CustomerNotices): Promise<number> {
    const open = this.openOf(workspaceId).filter((t) => t.mailboxId === mailboxId && followsMailbox(t.customerNotices));
    for (const ticket of open) ticket.customerNotices = { ...notices };
    return open.length;
  }

  async setTeamNotices(ticketId: string, notices: TeamNotices): Promise<void> {
    const ticket = this.tickets.find((t) => t.getId() === ticketId);
    if (ticket) ticket.teamNotices = { ...notices };
  }

  async countOpenByMailbox(workspaceId: string): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    for (const ticket of this.openOf(workspaceId)) {
      if (ticket.mailboxId && followsMailbox(ticket.customerNotices)) counts.set(ticket.mailboxId, (counts.get(ticket.mailboxId) ?? 0) + 1);
    }
    return counts;
  }

  private openOf(workspaceId: string): Ticket[] {
    return this.tickets.filter((t) => t.workspaceId === workspaceId && !t.deletedAt && !isClosedStatus(t.status));
  }

  getAll(): Ticket[] {
    return this.tickets;
  }
}
