import { Ticket } from './entities/ticket';
import { WorkspaceTicketStatus } from '../../ticket-status/domain/entities/workspace-ticket-status';
import { pausesSla } from './ticket-status-behaviour';

/**
 * The one place a ticket takes a status: the status and its behaviour always go together, and the
 * status must be one of the ticket's workspace. Entering a status that pauses the SLA stops its
 * clock; leaving it adds the time stopped, so the deadlines move that much later.
 */
export function applyStatus(ticket: Ticket, status: WorkspaceTicketStatus, now = new Date()): void {
  if (status.workspaceId !== ticket.workspaceId) {
    throw new Error(`Ticket status ${status.getId()} is not one of workspace ${ticket.workspaceId}`);
  }
  const wasPaused = pausesSla(ticket.status);
  const pauses = pausesSla(status.behaviour);
  if (pauses && !wasPaused) {
    ticket.slaPausedAt = now;
  } else if (!pauses && wasPaused) {
    if (ticket.slaPausedAt) {
      ticket.slaPausedSeconds += Math.max(0, Math.floor((now.getTime() - ticket.slaPausedAt.getTime()) / 1000));
    }
    ticket.slaPausedAt = null;
  }
  ticket.statusId = status.getId();
  ticket.status = status.behaviour;
}
