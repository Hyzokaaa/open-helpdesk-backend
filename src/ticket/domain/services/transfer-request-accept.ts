import { TicketAssignee, isDirectAssignee, transferAssignees } from '../ticket-assignees';
import { AccessDeniedError, DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { TransferRequest } from '../entities/transfer-request';
import { Ticket } from '../entities/ticket';
import { TransferRequestStatus } from '../enums/transfer-request-status.enum';
import { TicketStatus } from '../enums/ticket-status.enum';
import { TicketRepository } from '../repositories/ticket.repository';
import { TransferRequestRepository } from '../repositories/transfer-request.repository';
import { isQueueStatus } from '../ticket-status-behaviour';
import { applyStatus } from '../ticket-status-apply';
import { TicketStatusCatalog } from '../../../ticket-status/domain/ticket-status-catalog';

interface AcceptTransferRequestProps {
  requestId: string;
  /** The ticket the caller addressed; a request of another ticket is not found. */
  ticketId: string;
  workspaceId: string;
  userId: string;
}

interface AcceptResult {
  request: TransferRequest;
  ticket: Ticket;
  /** As the ticket was before: who had it and its status, for the assignment to be told */
  previousAssignees: TicketAssignee[];
  previousStatus: TicketStatus;
  previousStatusId: string;
}

export class AcceptTransferRequest {
  constructor(
    private readonly transferRequestRepository: TransferRequestRepository,
    private readonly ticketRepository: TicketRepository,
    private readonly statuses: TicketStatusCatalog,
  ) {}

  async execute(props: AcceptTransferRequestProps): Promise<AcceptResult> {
    const request = await this.transferRequestRepository.findById(props.requestId);
    if (!request || request.ticketId !== props.ticketId) throw new EntityNotFoundError('Transfer request not found');

    const ticket = await this.ticketRepository.findById(request.ticketId);
    if (!ticket || ticket.workspaceId !== props.workspaceId) throw new EntityNotFoundError('Ticket not found');

    if (request.targetUserId !== props.userId) {
      throw new AccessDeniedError('Only the target user can accept this transfer');
    }

    if (request.status !== TransferRequestStatus.PENDING) {
      throw new DomainValidationError('Transfer request is no longer pending');
    }

    if (request.expiresAt < new Date()) {
      request.status = TransferRequestStatus.EXPIRED;
      request.resolvedAt = new Date();
      await this.transferRequestRepository.update(request);
      throw new DomainValidationError('Transfer request has expired');
    }

    // Offered by someone who no longer has it by name, nor created it: the offer is out of date
    if (!isDirectAssignee(ticket, request.requesterId) && ticket.reporterId !== request.requesterId) {
      request.status = TransferRequestStatus.CANCELLED;
      request.resolvedAt = new Date();
      await this.transferRequestRepository.update(request);
      throw new DomainValidationError('Whoever offered this ticket no longer has it: the transfer was cancelled');
    }

    const previousAssignees = ticket.assignees;
    const previousStatus = ticket.status;
    const previousStatusId = ticket.statusId;
    ticket.assignees = transferAssignees(ticket.assignees, request.requesterId, request.targetUserId);
    if (isQueueStatus(ticket.status)) {
      applyStatus(ticket, await this.statuses.defaultFor(ticket.workspaceId, TicketStatus.PENDING));
    }
    await this.ticketRepository.update(ticket);

    request.status = TransferRequestStatus.ACCEPTED;
    request.resolvedAt = new Date();
    await this.transferRequestRepository.update(request);

    return { request, ticket, previousAssignees, previousStatus, previousStatusId };
  }
}
