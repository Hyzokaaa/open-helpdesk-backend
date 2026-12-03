/**
 * The colours a ticket status can have: palette tokens, as ticket categories use, which the client
 * turns into the shade of its theme. The seeded statuses take theirs from here too.
 */
export const TICKET_STATUS_COLORS = ['red', 'yellow', 'green', 'blue', 'purple', 'pink', 'teal', 'orange', 'gray'] as const;

export type TicketStatusColor = (typeof TICKET_STATUS_COLORS)[number];

export function isTicketStatusColor(value: unknown): value is TicketStatusColor {
  return typeof value === 'string' && (TICKET_STATUS_COLORS as readonly string[]).includes(value);
}
