import { Ticket } from './entities/ticket';
import { isDoneStatus } from './ticket-status-behaviour';

/**
 * How long a resolved ticket stays reopenable by its customer: replying to it (by email) or
 * reopening it from the portal brings it back to work; after that, writing again opens a new
 * ticket, a follow-up of this one. Each workspace sets it; 0 means a reply never reopens.
 */
export const DEFAULT_REOPEN_WINDOW_DAYS = 14;
export const MAX_REOPEN_WINDOW_DAYS = 365;

const DAY_MS = 24 * 3600 * 1000;

/** Until when the customer's reply reopens it; null when it does not (not resolved, discarded, or no window). */
export function reopenWindowEnd(ticket: Ticket, windowDays: number): Date | null {
  if (!isDoneStatus(ticket.status) || !ticket.resolvedAt || windowDays <= 0) return null;
  return new Date(ticket.resolvedAt.getTime() + windowDays * DAY_MS);
}

/** Whether the customer writing now reopens it, instead of opening a follow-up. */
export function customerReplyReopens(ticket: Ticket, windowDays: number, now = new Date()): boolean {
  const end = reopenWindowEnd(ticket, windowDays);
  return !!end && now < end;
}

/** Reopens a resolved ticket its customer wrote to by email (the application's ReopenTicketCommand). */
export interface TicketCustomerReopener {
  execute(props: {
    ticketId: string;
    workspaceId: string;
    workspaceName: string;
    workspaceSlug: string;
    userId: string;
    note: string;
    windowDays: number;
    withoutCustomerEmails?: boolean;
  }): Promise<unknown>;
}
