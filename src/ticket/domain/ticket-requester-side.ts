import { Ticket } from './entities/ticket';
import { TicketSource } from './enums/ticket-source.enum';
import { isDirectAssignee } from './ticket-assignees';

/**
 * Whether this person is the ticket's requester and nothing more on it: on that ticket they are its
 * customer side, whatever their role in the workspace. An agent who asked for something hears of it,
 * and writes on it, as anyone who asks would; once it is assigned to them it is their work, and they
 * are the team on it again. Only being assigned directly counts: a team of theirs being assigned does
 * not make them work on what they asked for.
 *
 * A ticket opened through the API is reported by the key's creator unless it names the customer:
 * that person registers what an integration sends, they do not ask for it, so their role decides.
 */
export function isRequesterOnly(ticket: Pick<Ticket, 'reporterId' | 'assignees' | 'source'> | null | undefined, userId: string): boolean {
  return !!ticket && ticket.source !== TicketSource.API && ticket.reporterId === userId && !isDirectAssignee(ticket, userId);
}
