/**
 * What a status does (its behaviour), not the status itself: every workspace has its own statuses,
 * each with one of these behaviours, fixed when it is created. The ticket keeps a copy next to its
 * status, so the queue, SLA and reports filter by it.
 */
export enum TicketStatus {
  OPEN = 'open',
  PENDING = 'pending',
  IN_PROGRESS = 'in-progress',
  /** Waiting on the requester or a third party. */
  WAITING = 'waiting',
  RESOLVED = 'resolved',
  DISCARDED = 'discarded',
}
