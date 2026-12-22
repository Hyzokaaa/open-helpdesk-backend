import { DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { Ticket } from '../entities/ticket';
import { TicketDiscardReason } from '../enums/ticket-discard-reason.enum';
import { TicketStatus } from '../enums/ticket-status.enum';
import { TicketRepository } from '../repositories/ticket.repository';
import { markResolved } from '../ticket-resolution';
import { assigneesForStatus } from '../ticket-assignment-rule';
import { TicketAssignee } from '../ticket-assignees';
import { SELECTABLE_STATUSES, isClosedStatus, isDiscardedStatus, isDoneStatus, isQueueStatus } from '../ticket-status-behaviour';
import { applyStatus } from '../ticket-status-apply';
import { TicketStatusCatalog, TicketStatusRequest } from '../../../ticket-status/domain/ticket-status-catalog';
import { WorkspaceTicketStatus } from '../../../ticket-status/domain/entities/workspace-ticket-status';

/** Said when a closed ticket is moved back to work: that is reopening, with its own reason. */
export const USE_REOPEN_MESSAGE = 'A resolved or discarded ticket is reopened with POST /tickets/:id/reopen, giving a reason';

const ALL_STATUSES = SELECTABLE_STATUSES;

/** Only admins and supervisors send a ticket back to the queue; from the queue it goes anywhere. */
function allowedFrom(status: TicketStatus): TicketStatus[] {
  return isQueueStatus(status) ? ALL_STATUSES : ALL_STATUSES.filter((s) => !isQueueStatus(s));
}

export interface StatusChange extends TicketStatusRequest {
  discardReason?: TicketDiscardReason;
  canMoveToOpen?: boolean;
  /** Who takes it when it goes to work with nobody assigned (whoever moved it); null refuses it. */
  takerId?: string | null;
}

interface ChangeTicketStatusProps extends StatusChange {
  ticketId: string;
  userId: string;
}

/** What a change does to a ticket, decided before anything is saved. */
export interface StatusChangePlan {
  /** Null: it keeps the status it has. */
  target: WorkspaceTicketStatus | null;
  status: TicketStatus;
  assignees: TicketAssignee[];
  discardReason: TicketDiscardReason | null;
}

export class ChangeTicketStatus {
  constructor(
    private readonly repository: TicketRepository,
    private readonly statuses: TicketStatusCatalog,
  ) {}

  /**
   * The status the ticket goes to; null when only its behaviour is asked for and the ticket already
   * has it, so it keeps its own status of that behaviour.
   */
  async target(ticket: Ticket, request: TicketStatusRequest): Promise<WorkspaceTicketStatus | null> {
    if (!request.statusId && request.status === ticket.status) return null;
    return this.statuses.requested(ticket.workspaceId, request, ticket.statusId);
  }

  /**
   * Checks the change against the ticket as it is and says what it would do, without touching it:
   * whoever must refuse a change before doing something else (a comment sent with it) asks here.
   */
  async plan(ticket: Ticket, props: StatusChange): Promise<StatusChangePlan> {
    const target = await this.target(ticket, props);
    const status = target?.behaviour ?? ticket.status;

    // Reopening has its own action, with a reason; changing the status never does it
    if (isClosedStatus(ticket.status) && !isClosedStatus(status)) {
      throw new DomainValidationError(USE_REOPEN_MESSAGE);
    }

    const allowed = props.canMoveToOpen
      ? ALL_STATUSES
      : allowedFrom(ticket.status);
    if (!allowed.includes(status)) {
      throw new DomainValidationError(
        `Cannot transition from '${ticket.status}' to '${status}'`,
      );
    }

    // The queue lets go of whoever had it; work with nobody takes whoever moved it
    const assignees = assigneesForStatus(status, ticket.assignees, props.takerId ?? null);

    // From one discarded status to another the reason stays, unless a new one is given
    const discardReason = isDiscardedStatus(status)
      ? props.discardReason ?? (isDiscardedStatus(ticket.status) ? ticket.discardReason : null)
      : null;
    if (isDiscardedStatus(status) && !discardReason) {
      throw new DomainValidationError('Discard reason is required');
    }

    return { target, status, assignees, discardReason };
  }

  async execute(props: ChangeTicketStatusProps): Promise<Ticket> {
    const ticket = await this.repository.findById(props.ticketId);
    if (!ticket) {
      throw new EntityNotFoundError('Ticket not found');
    }

    const { target, status, assignees, discardReason } = await this.plan(ticket, props);
    const was = ticket.status;
    ticket.assignees = assignees;
    if (target) applyStatus(ticket, target);

    if (isDoneStatus(status)) {
      // From one done status to another it stays resolved by whoever resolved it, when they did
      if (!isDoneStatus(was)) markResolved(ticket, props.userId);
    } else if (isDiscardedStatus(status)) {
      ticket.discardReason = discardReason;
    } else {
      ticket.resolvedAt = null;
      ticket.resolvedById = null;
      ticket.discardReason = null;
      // Back to work: whatever a rule resolved now counts like any other ticket
      ticket.excludedFromMetrics = false;
    }

    await this.repository.update(ticket);
    return ticket;
  }
}
