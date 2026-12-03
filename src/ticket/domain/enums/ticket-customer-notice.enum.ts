/**
 * The emails the customer side of a ticket can get, by what they are about. Named without a
 * channel, so other channels (routes) can share them later.
 */
export enum TicketCustomerNotice {
  /** "We received your request": the confirmation when the ticket opens. */
  RECEIVED = 'received',
  /** A reply of the team on the ticket. */
  REPLY = 'reply',
  STATUS_CHANGED = 'status-changed',
  REOPENED = 'reopened',
  SATISFACTION_SURVEY = 'satisfaction-survey',
}
