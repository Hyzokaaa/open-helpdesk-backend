import { DomainValidationError } from '../../shared/domain/errors';
import { TicketStatus } from './enums/ticket-status.enum';
import { isQueueStatus, isWorkStatus } from './ticket-status-behaviour';
import { TicketAssignee, agentAssignee } from './ticket-assignees';

/*
 * How status and assignees fit together: the queue (Open) has nobody, while work (Pending, In
 * progress, Waiting) is somebody's: one agent or team at least. Closed statuses take either. Every action that touches one of
 * the two goes through here, so the board, the ticket, the list and the API agree. They speak of
 * behaviours: the workspace status a behaviour lands on is the caller's to pick.
 */

/** Said when work is asked for with nobody to do it, and nobody can be taken for it. */
export const NEEDS_ASSIGNEE_MESSAGE = 'A pending, in-progress or waiting ticket needs somebody assigned: assign it first';
const QUEUE_TAKES_NOBODY_MESSAGE = 'An open ticket is in the queue: it has nobody assigned';

/** Both asked for at once, explicitly: they must fit, or it is a 400. */
export function ensureAssignmentFits(status: TicketStatus, assignees: readonly TicketAssignee[]): void {
  if (isQueueStatus(status) && assignees.length) throw new DomainValidationError(QUEUE_TAKES_NOBODY_MESSAGE);
  if (isWorkStatus(status) && !assignees.length) throw new DomainValidationError(NEEDS_ASSIGNEE_MESSAGE);
}

/**
 * Both chosen, but the assignee may have dropped out (no longer on the team): work with nobody to
 * do it falls back to the queue. Asking for the queue with somebody is still a contradiction.
 */
export function settleAssignment(status: TicketStatus, assignees: readonly TicketAssignee[]): TicketStatus {
  if (isQueueStatus(status) && assignees.length) throw new DomainValidationError(QUEUE_TAKES_NOBODY_MESSAGE);
  if (isWorkStatus(status) && !assignees.length) return TicketStatus.OPEN;
  return status;
}

/** Only the assignees change: somebody takes a queued ticket to Pending, nobody sends work back to the queue. */
export function statusForAssignee(status: TicketStatus, assignees: readonly TicketAssignee[]): TicketStatus {
  if (isQueueStatus(status) && assignees.length) return TicketStatus.PENDING;
  if (isWorkStatus(status) && !assignees.length) return TicketStatus.OPEN;
  return status;
}

/**
 * Only the status changes: the queue lets go of whoever had it, and work with nobody takes
 * `takerId` (whoever moved it, as a pickup would); with no taker, it is a 400.
 */
export function assigneesForStatus(status: TicketStatus, assignees: TicketAssignee[], takerId: string | null): TicketAssignee[] {
  if (isQueueStatus(status)) return [];
  if (isWorkStatus(status) && !assignees.length) {
    if (!takerId) throw new DomainValidationError(NEEDS_ASSIGNEE_MESSAGE);
    return [agentAssignee(takerId)];
  }
  return assignees;
}
