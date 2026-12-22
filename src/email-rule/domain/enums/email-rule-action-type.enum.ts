export enum EmailRuleActionType {
  REJECT = 'reject',
  SET_DEPARTMENT = 'set-department',
  SET_PRIORITY = 'set-priority',
  SET_CATEGORY = 'set-category',
  ADD_TAGS = 'add-tags',
  /** Who the ticket is born assigned to: a comma list of user ids and "team:<id>". */
  ASSIGN_TO = 'assign-to',
  SET_ORGANIZATION = 'set-organization',
  SET_STATUS = 'set-status',
  SET_PROJECT = 'set-project',
  /** A custom field's value: the action also names the field (fieldId). */
  SET_CUSTOM_FIELD = 'set-custom-field',
  /** Followers of the ticket: a comma list of user ids. */
  ADD_PARTICIPANTS = 'add-participants',
  /** Tells team members: a comma list of "user:<id>", "team:<id>" and "department:<id>". */
  NOTIFY = 'notify',
  /**
   * The sender gets no emails at all: value "sender" (their contact is flagged: none of their tickets
   * get emails from the workspace). Before 1.44 it also had "ticket", only this ticket: that is now
   * "notifications" with "team-only", and older rules read as such.
   */
  DO_NOT_EMAIL = 'do-not-email',
  /** Who hears of the new ticket (EmailRuleNotifications): the customer side, the team, both or nobody. */
  NOTIFICATIONS = 'notifications',
  /**
   * An automatic message on the new ticket, with the rule's text (value): the workspace speaks, no
   * person. The customer gets it as a reply unless emails are off for the ticket.
   */
  ADD_COMMENT = 'add-comment',
}
