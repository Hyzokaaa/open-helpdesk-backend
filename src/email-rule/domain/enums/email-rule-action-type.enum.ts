export enum EmailRuleActionType {
  REJECT = 'reject',
  SET_DEPARTMENT = 'set-department',
  SET_PRIORITY = 'set-priority',
  SET_CATEGORY = 'set-category',
  ADD_TAGS = 'add-tags',
  ASSIGN_TO = 'assign-to',
  SET_ORGANIZATION = 'set-organization',
  SET_STATUS = 'set-status',
  SET_PROJECT = 'set-project',
  /** A custom field's value: the action also names the field (fieldId). */
  SET_CUSTOM_FIELD = 'set-custom-field',
  /** Followers of the ticket: a comma list of user ids. */
  ADD_PARTICIPANTS = 'add-participants',
  /** Tells team members: a comma list of "user:<id>" and "department:<id>". */
  NOTIFY = 'notify',
  /**
   * No email goes to the customer side: value "ticket" (only this ticket, the default) or "sender"
   * (their contact is flagged: none of their tickets get emails from the workspace).
   */
  DO_NOT_EMAIL = 'do-not-email',
}
