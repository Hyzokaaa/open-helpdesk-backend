import { EntityNotFoundError } from '../../../shared/domain/errors';
import { Ticket } from '../entities/ticket';
import { TicketRepository } from '../repositories/ticket.repository';
import { statusForAssignee } from '../ticket-assignment-rule';
import { TicketAssignee, normalizeAssignees } from '../ticket-assignees';
import { applyStatus } from '../ticket-status-apply';
import { TicketStatusCatalog } from '../../../ticket-status/domain/ticket-status-catalog';

interface AssignTicketProps {
  ticketId: string;
  /** The whole list it ends up with: agents and teams, already checked to be of the workspace. */
  assignees: TicketAssignee[];
}

export class AssignTicket {
  constructor(
    private readonly repository: TicketRepository,
    private readonly statuses: TicketStatusCatalog,
  ) {}

  async execute(props: AssignTicketProps): Promise<Ticket> {
    const ticket = await this.repository.findById(props.ticketId);
    if (!ticket) {
      throw new EntityNotFoundError('Ticket not found');
    }

    ticket.assignees = normalizeAssignees(props.assignees);
    // Assigned from the queue it becomes Pending; left with nobody, work goes back to the queue.
    // A status whose behaviour still fits is kept as it is.
    const behaviour = statusForAssignee(ticket.status, ticket.assignees);
    if (behaviour !== ticket.status) applyStatus(ticket, await this.statuses.defaultFor(ticket.workspaceId, behaviour));

    await this.repository.update(ticket);
    return ticket;
  }
}
