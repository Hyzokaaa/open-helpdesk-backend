/**
 * Optional extension point: workspaces whose mailboxes should not be read for now, though they are
 * neither suspended nor deleted. Their mail waits on the IMAP server and is read once they are no longer
 * held. The core registers no provider: without one, nothing is held.
 */
export const INBOUND_MAIL_HOLD = 'INBOUND_MAIL_HOLD';

export interface InboundMailHold {
  /** Ids of the workspaces whose incoming mail is held right now. */
  heldWorkspaceIds(): Promise<string[]>;
}

/** Published by a provider when what it holds changes, so mailboxes stop or start now, not at the next refresh. */
export const INBOUND_MAIL_HOLD_CHANGED_EVENT = 'inbound-mail.hold.changed';
