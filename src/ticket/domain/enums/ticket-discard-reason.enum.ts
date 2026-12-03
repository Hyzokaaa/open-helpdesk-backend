export enum TicketDiscardReason {
  DUPLICATE = 'duplicate',
  SPAM = 'spam',
  NO_RESPONSE = 'no-response',
  WONT_FIX = 'wont-fix',
  /** An email rule put the ticket in a discarded status as it arrived; the activity names the rule. */
  EMAIL_RULE = 'email-rule',
}
