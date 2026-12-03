import { DomainValidationError } from '../../shared/domain/errors';
import { Ticket } from './entities/ticket';
import { isClosedStatus } from './ticket-status-behaviour';

/**
 * A resolved or discarded ticket is closed until it is reopened: nobody writes on it from the app,
 * the portal or the API. A customer's email to it reopens it within the workspace's window, or
 * opens a follow-up (see customerReplyReopens).
 */
export function ensureOpenForReply(ticket: Ticket): void {
  if (isClosedStatus(ticket.status)) throw new DomainValidationError('This ticket is closed: reopen it to write on it');
}
