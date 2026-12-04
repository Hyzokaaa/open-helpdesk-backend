/** What happens, once a workspace is reactivated, to the email its mailboxes got while it was suspended. */
export enum MailWhileSuspended {
  /** Becomes tickets and replies, but customers get no confirmations for it. */
  QUIET = 'quiet',
  /** Becomes tickets and replies as if it had just arrived, confirmations included. */
  NORMAL = 'normal',
  /** Left out: marked as handled, it stays only on the mail server. */
  DISCARD = 'discard',
}
