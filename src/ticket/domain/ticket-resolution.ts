import { Ticket } from './entities/ticket';

/**
 * Marks who resolved it and when, once it is in a done status (see applyStatus); the first
 * resolution is kept apart, for good.
 */
export function markResolved(ticket: Ticket, userId: string, at = new Date()): void {
  ticket.resolvedAt = at;
  ticket.resolvedById = userId;
  ticket.discardReason = null;
  if (!ticket.firstResolvedAt) ticket.firstResolvedAt = at;
}
