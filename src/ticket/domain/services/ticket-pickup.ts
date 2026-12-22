import { DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { Ticket } from '../entities/ticket';
import { TicketStatus } from '../enums/ticket-status.enum';
import { TicketRepository } from '../repositories/ticket.repository';
import { markResolved } from '../ticket-resolution';
import { ensureAssignmentFits } from '../ticket-assignment-rule';
import { agentAssignee } from '../ticket-assignees';
import { isDoneStatus, isQueueStatus } from '../ticket-status-behaviour';
import { applyStatus } from '../ticket-status-apply';
import { TicketStatusCatalog, TicketStatusRequest } from '../../../ticket-status/domain/ticket-status-catalog';

const VALID_PICKUP_STATUSES = [TicketStatus.PENDING, TicketStatus.IN_PROGRESS, TicketStatus.RESOLVED];

/** Where it goes; nothing said, the default Pending status. */
interface PickupTicketProps extends TicketStatusRequest {
  ticketId: string;
  workspaceId: string;
  userId: string;
}

export interface PickupTicketResult {
  ticket: Ticket;
  /** The queue status it was taken from. */
  previousStatusId: string;
}

export class PickupTicket {
  constructor(
    private readonly repository: TicketRepository,
    private readonly statuses: TicketStatusCatalog,
  ) {}

  async execute(props: PickupTicketProps): Promise<PickupTicketResult> {
    const ticket = await this.repository.findById(props.ticketId);
    if (!ticket || ticket.workspaceId !== props.workspaceId) throw new EntityNotFoundError('Ticket not found');

    if (!isQueueStatus(ticket.status)) {
      throw new DomainValidationError('Only open tickets can be picked up');
    }

    const target = await this.statuses.requested(ticket.workspaceId, {
      status: props.status ?? (props.statusId ? undefined : TicketStatus.PENDING),
      statusId: props.statusId,
    });
    const targetStatus = target.behaviour;
    if (!VALID_PICKUP_STATUSES.includes(targetStatus)) {
      throw new DomainValidationError('Invalid pickup status');
    }

    // Whoever picks it up has it, so every pickup status fits the rule
    ensureAssignmentFits(targetStatus, [agentAssignee(props.userId)]);
    const previousStatusId = ticket.statusId;
    ticket.assignees = [agentAssignee(props.userId)];
    applyStatus(ticket, target);
    // Resolved straight from the queue: who and when count, as for any resolution
    if (isDoneStatus(targetStatus)) markResolved(ticket, props.userId);

    await this.repository.update(ticket);
    return { ticket, previousStatusId };
  }
}
