import { TicketStatus } from './enums/ticket-status.enum';

/*
 * What each behaviour means. The code asks these questions ("is it closed?") and never compares a
 * status by its value, so a workspace's own statuses behave as the behaviour they were made with.
 */

/** In the queue: nobody has it. */
export const QUEUE_STATUSES: TicketStatus[] = [TicketStatus.OPEN];

/** Somebody's work: these always have an assignee. */
export const WORK_STATUSES: TicketStatus[] = [TicketStatus.PENDING, TicketStatus.IN_PROGRESS, TicketStatus.WAITING];

/** Closed: done or discarded. Going back to work from here is reopening. */
export const CLOSED_STATUSES: TicketStatus[] = [TicketStatus.RESOLVED, TicketStatus.DISCARDED];

/** What a ticket can be moved to and what the API documents: every behaviour. */
export const SELECTABLE_STATUSES: TicketStatus[] = Object.values(TicketStatus);

/** The SLA clock stops while a ticket is in one of these. */
export const SLA_PAUSING_STATUSES: TicketStatus[] = [TicketStatus.WAITING];

export function isQueueStatus(status: TicketStatus): boolean {
  return QUEUE_STATUSES.includes(status);
}

export function isWorkStatus(status: TicketStatus): boolean {
  return WORK_STATUSES.includes(status);
}

export function isClosedStatus(status: TicketStatus): boolean {
  return CLOSED_STATUSES.includes(status);
}

/** Done: the work finished (reopening and the satisfaction survey hang on it). */
export function isDoneStatus(status: TicketStatus): boolean {
  return status === TicketStatus.RESOLVED;
}

export function isDiscardedStatus(status: TicketStatus): boolean {
  return status === TicketStatus.DISCARDED;
}

export function pausesSla(status: TicketStatus): boolean {
  return SLA_PAUSING_STATUSES.includes(status);
}
