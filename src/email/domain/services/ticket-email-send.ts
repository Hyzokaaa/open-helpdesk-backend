import { Mailbox, MailboxSendingProblem } from '../../../mailbox/domain/entities/mailbox';
import { MailboxRepository } from '../../../mailbox/domain/repositories/mailbox.repository';
import { SaveSentCopy } from '../../../mailbox/domain/services/mailbox-save-sent-copy';
import { RecordMailboxSend } from '../../../mailbox/domain/services/mailbox-record-send';
import { SmtpConfig } from '../../../workspace/domain/entities/workspace-email-sender';
import { WorkspaceEmailSenderRepository } from '../../../workspace/domain/repositories/workspace-email-sender.repository';
import { EmailService, SendEmailParams, SendEmailResult } from '../email.service';
import { SentMessage, sendViaWorkspaceSmtp } from '../workspace-email-send';
import { isUndeliverableOnly, sendToDeliverable } from '../send-to-deliverable';
import { sendWorkspaceEmail } from '../resolve-email-sender';

/** Who a ticket's emails go out as. */
export interface TicketEmailSender {
  /** The workspace of the ticket: its sender takes the notices to the agents (see sendToTeam). */
  workspaceId: string;
  /** Null: the installation's email service. */
  config: SmtpConfig | null;
  via: 'mailbox' | 'workspace' | 'global';
  /**
   * The mailbox whose sends these are: the one it sends as (via 'mailbox'), or the one the
   * workspace sender is linked to (via 'workspace'), whose server it goes out through.
   */
  mailbox: Mailbox | null;
  /**
   * Set when nothing goes out: the ticket's mailbox has its own server not complete, or replies as
   * a workspace sender that does not exist. Never swapped for the installation's address.
   */
  cannotSend?: MailboxSendingProblem;
}

/**
 * Sends the emails of a ticket's thread (confirmation, replies, status changes…) as the mailbox
 * the ticket came in through, when that mailbox sends on its own; otherwise as the workspace, else
 * as the installation. A mailbox whose server fails is never swapped for another sender: the
 * customer would get the reply from an address they did not write to. Nor is a mailbox that cannot
 * send at all (its own server not complete, or replying as a workspace sender that does not
 * exist): its emails do not go out, and each is recorded as not sent with the reason. The failure is recorded
 * on the mailbox, so its settings say so, and cleared by the next send that works.
 *
 * An email sent as a mailbox that saves a copy of what it sends is then saved, as sent, in its
 * Sent folder (`saveSentCopy`): only after the send worked, and nothing there changes the send.
 *
 * A workspace sender linked to a mailbox sends through that mailbox, so the same holds for it:
 * the failure on that mailbox, the copy in its Sent folder. These are the emails of the
 * conversations the team keeps there; the workspace's other emails (notices to the team,
 * invitations) only note their failures (see sendWorkspaceEmail).
 *
 * Notices to the agents about a ticket are not the customer's conversation: they go out as the
 * workspace sender, else the installation (sendToTeam), whatever mailbox the ticket came through,
 * and never land in a mailbox's Sent folder.
 */
export class SendTicketEmail {
  constructor(
    private readonly globalService: EmailService,
    private readonly mailboxes: MailboxRepository,
    private readonly senders: WorkspaceEmailSenderRepository,
    private readonly saveSentCopy?: SaveSentCopy,
  ) {}

  /** The sender for a ticket of the workspace that came in through that mailbox (null for portal and dashboard tickets), at the address it was sent to. */
  async resolve(workspaceId: string, ticketMailboxId: string | null | undefined, receivedAddress?: string | null): Promise<TicketEmailSender> {
    const workspaceSender = await this.senders.findByWorkspaceId(workspaceId);
    const mailbox = ticketMailboxId ? await this.mailboxes.findById(ticketMailboxId) : null;
    // Pausing a mailbox only stops reading it: its tickets still get their emails from its address.
    // A deleted mailbox, or one of another workspace, sends nothing: the workspace does
    if (mailbox && mailbox.workspaceId === workspaceId) {
      const cannotSend = mailbox.sendingProblem(workspaceSender);
      if (cannotSend) return { workspaceId, config: null, via: 'mailbox', mailbox, cannotSend };
      const config = mailbox.smtpConfig(receivedAddress);
      if (config) return { workspaceId, config, via: 'mailbox', mailbox };
    }
    // Its server, or the linked mailbox's (as that mailbox has it now)
    if (workspaceSender?.hasServer()) return { workspaceId, config: workspaceSender.getSmtpConfig(), via: 'workspace', mailbox: workspaceSender.sendingMailbox() };
    return { workspaceId, config: null, via: 'global', mailbox: null };
  }

  /**
   * The mailbox whose Sent folder keeps what a mailbox sends: itself, or the workspace's mailbox of
   * the address it sends as; none when that address is not one of the workspace's mailboxes.
   */
  private async sentFrom(mailbox: Mailbox): Promise<Mailbox | null> {
    if (!mailbox.fromAddress) return mailbox;
    if (!mailbox.workspaceId) return null;
    const all = await this.mailboxes.findAllByWorkspaceId(mailbox.workspaceId);
    return all.find((m) => m.address.trim().toLowerCase() === mailbox.fromAddress) ?? null;
  }

  /**
   * A notice about a ticket to its agents: as the workspace sender, else the installation, never as
   * the ticket's mailbox, so it neither depends on that mailbox being able to send nor fills its Sent folder.
   */
  async sendToTeam(workspaceId: string, params: SendEmailParams): Promise<SendEmailResult> {
    return sendWorkspaceEmail(this.globalService, await this.senders.findByWorkspaceId(workspaceId), params, this.mailboxes);
  }

  /** An email of the ticket's thread to a customer, or with `toTeam`, a notice to its agents (see sendToTeam). */
  async send(sender: TicketEmailSender, params: SendEmailParams, opts: { toTeam?: boolean } = {}): Promise<SendEmailResult> {
    if (opts.toTeam) return this.sendToTeam(sender.workspaceId, params);
    if (sender.cannotSend) return { success: false, cannotSend: sender.cannotSend, via: sender.via, ...(sender.mailbox && { mailboxId: sender.mailbox.getId() }) };
    if (!sender.config) return { ...(await this.globalService.send(params)), via: 'global' };

    // The message itself is kept here for the Sent folder; callers only report the outcome.
    // Recipients whose domain cannot receive email are left out, as the installation's service does
    const config = sender.config;
    let sentMessage: SentMessage | undefined;
    const result = await sendToDeliverable(this.globalService.recipientCheck, params, async (checked) => {
      const { sentMessage: message, ...outcome } = await sendViaWorkspaceSmtp(config, { ...checked, from: config.from });
      sentMessage = message;
      return outcome;
    });
    if (!sender.mailbox) return { ...result, via: sender.via };

    const mailbox = sender.mailbox;
    // Nothing went out and no server was asked: the mailbox's sending did not fail
    if (isUndeliverableOnly(result)) return { ...result, via: sender.via, mailboxId: mailbox.getId() };
    await new RecordMailboxSend(this.mailboxes).execute({ mailbox, result });
    // Only an email that went out; SaveSentCopy never throws, so the send's outcome stays as it is.
    // The copy goes where it was sent from: this mailbox, or the one of the address it sends as
    const copyTo = result.success && sentMessage && this.saveSentCopy ? await this.sentFrom(mailbox) : null;
    if (copyTo?.saveSentCopy && sentMessage && this.saveSentCopy) {
      await this.saveSentCopy.execute({ mailbox: copyTo, ...sentMessage, to: params.to, subject: params.subject });
    }
    return { ...result, via: sender.via, mailboxId: mailbox.getId() };
  }
}
