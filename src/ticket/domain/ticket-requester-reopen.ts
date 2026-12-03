import { Ticket } from './entities/ticket';
import { reopenWindowEnd } from './ticket-reopen-window';

/** Until when the requester can reopen it from the portal, while resolved; null when they cannot. */
export function requesterReopenUntil(ticket: Ticket, viewerId: string, windowDays: number, now = new Date()): string | null {
  if (ticket.reporterId !== viewerId) return null;
  const until = reopenWindowEnd(ticket, windowDays);
  return until && until > now ? until.toISOString() : null;
}
