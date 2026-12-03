import { TicketStatus } from '../../ticket/domain/enums/ticket-status.enum';
import { TicketStatusColor } from './ticket-status-colors';

/**
 * The statuses every workspace starts with, one per behaviour and each its default, in this order.
 * They have no name: each person reads them in their own language until somebody renames them.
 */
export const DEFAULT_TICKET_STATUSES: { behaviour: TicketStatus; color: TicketStatusColor; position: number }[] = [
  { behaviour: TicketStatus.OPEN, color: 'yellow', position: 0 },
  { behaviour: TicketStatus.PENDING, color: 'gray', position: 1 },
  { behaviour: TicketStatus.IN_PROGRESS, color: 'blue', position: 2 },
  { behaviour: TicketStatus.WAITING, color: 'purple', position: 3 },
  { behaviour: TicketStatus.RESOLVED, color: 'green', position: 4 },
  { behaviour: TicketStatus.DISCARDED, color: 'red', position: 5 },
];
