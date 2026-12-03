/** How replies to a mailbox's tickets go out. */
export enum MailboxSendMode {
  /** With the workspace's sender (or the installation's), as before mailboxes could send. */
  WORKSPACE = 'workspace',
  /** The workspace's SMTP server, from this mailbox's address (servers or relays that allow it). */
  WORKSPACE_AS_ADDRESS = 'workspace-as-address',
  /** The mailbox's own SMTP server: most servers only send from the account that signs in. */
  OWN_SMTP = 'own-smtp',
}
