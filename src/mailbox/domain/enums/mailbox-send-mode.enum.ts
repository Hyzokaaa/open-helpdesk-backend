/** How replies to a mailbox's tickets go out. */
export enum MailboxSendMode {
  /** As the workspace sender: the mailbox only receives. Without a workspace sender it sends nothing. */
  WORKSPACE = 'workspace',
  /** As itself, through its own SMTP server and account (any account: a relay's too). */
  OWN_SMTP = 'own-smtp',
}
