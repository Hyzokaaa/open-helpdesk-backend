/**
 * What the team hears of a ticket, by what it is about: the events a ticket's team notices can
 * turn off. What someone asked for by name (a rule's "notify") is not on this list: it always
 * goes out.
 */
export enum TicketTeamNotice {
  /** The "new ticket" notice. */
  CREATED = 'created',
  /** The customer side wrote again, also as an unattended reply. */
  CUSTOMER_REPLY = 'customer-reply',
  /** Somebody on the team commented. */
  TEAM_COMMENT = 'team-comment',
  /** The ticket was assigned, unassigned, or is in work with nobody assigned. */
  ASSIGNMENT = 'assignment',
  /** Somebody was mentioned in a comment. */
  MENTION = 'mention',
  STATUS_CHANGED = 'status-changed',
  REOPENED = 'reopened',
  /** A transfer was asked for, or answered. */
  TRANSFER = 'transfer',
  /** A first-response or resolution target was missed. */
  SLA_BREACHED = 'sla-breached',
}

/** The ways the team hears of a ticket: the person's own channels, and the workspace's chat rooms. */
export enum TeamNoticeChannel {
  IN_APP = 'inApp',
  EMAIL = 'email',
  /** A person's own chat (Matrix direct messages). */
  CHAT = 'matrix',
  /** The workspace's chat rooms. */
  ROOMS = 'rooms',
}
