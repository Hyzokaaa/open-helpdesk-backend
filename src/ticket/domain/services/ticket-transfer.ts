import { isDirectAssignee, transferAssignees } from '../ticket-assignees';
import { AccessDeniedError, EntityNotFoundError } from '../../../shared/domain/errors';
import { Ticket } from '../entities/ticket';
import { TicketStatus } from '../enums/ticket-status.enum';
import { TicketRepository } from '../repositories/ticket.repository';
import { isQueueStatus } from '../ticket-status-behaviour';
import { applyStatus } from '../ticket-status-apply';
import { TicketStatusCatalog } from '../../../ticket-status/domain/ticket-status-catalog';

interface TransferTicketProps {
  ticketId: string;
  fromUserId: string;
  toUserId: string;
}

export class TransferTicket {
  constructor(
    private readonly repository: TicketRepository,
    private readonly statuses: TicketStatusCatalog,
  ) {}

  async execute(props: TransferTicketProps): Promise<Ticket> {
    const ticket = await this.repository.findById(props.ticketId);
    if (!ticket) throw new EntityNotFoundError('Ticket not found');

    // Only an agent it is assigned to directly hands it on: having it through a team is not theirs to give
    const isAssignee = isDirectAssignee(ticket, props.fromUserId);
    const isCreator = ticket.reporterId === props.fromUserId;

    if (!isAssignee && !isCreator) {
      throw new AccessDeniedError('You can only transfer tickets assigned to you or created by you');
    }

    ticket.assignees = transferAssignees(ticket.assignees, props.fromUserId, props.toUserId);

    if (isQueueStatus(ticket.status)) {
      applyStatus(ticket, await this.statuses.defaultFor(ticket.workspaceId, TicketStatus.PENDING));
    }

    await this.repository.update(ticket);
    return ticket;
  }
}
