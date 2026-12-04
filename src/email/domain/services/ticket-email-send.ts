import { Mailbox } from '../../../mailbox/domain/entities/mailbox';
import { MailboxRepository } from '../../../mailbox/domain/repositories/mailbox.repository';
import { SaveSentCopy } from '../../../mailbox/domain/services/mailbox-save-sent-copy';
import { RecordMailboxSend } from '../../../mailbox/domain/services/mailbox-record-send';
import { SmtpConfig } from '../../../workspace/domain/entities/workspace-email-sender';
import { WorkspaceEmailSenderRepository } from '../../../workspace/domain/repositories/workspace-email-sender.repository';
import { EmailService, SendEmailParams, SendEmailResult } from '../email.service';
import { SentMessage, sendViaWorkspaceSmtp } from '../workspace-email-send';
import { isUndeliverableOnly, sendToDeliverable } from '../send-to-deliverable';

/** Who a ticket's emails go out as. */
export interface TicketEmailSender {
  /** Null: the installation's email service. */
  config: SmtpConfig | null;
  via: 'mailbox' | 'workspace' | 'global';
  /**
   * The mailbox whose sends these are: the one it sends as (via 'mailbox'), or the one the
   * workspace sender is linked to (via 'workspace'), whose server it goes out through.
   */
  mailbox: Mailbox | null;
}

/**
 * Sends the emails of a ticket's thread (confirmation, replies, status changes…) as the mailbox
 * the ticket came in through, when that mailbox sends on its own; otherwise as the workspace, else
 * as the installation. A mailbox whose server fails is never swapped for another sender: the
 * customer would get the reply from an address they did not write to. The failure is recorded
 * on the mailbox, so its settings say so, and cleared by the next send that works.
 *
 * An email sent as a mailbox that saves a copy of what it sends is then saved, as sent, in its
 * Sent folder (`saveSentCopy`): only after the send worked, and nothing there changes the send.
 *
 * A workspace sender linked to a mailbox sends through that mailbox, so the same holds for it:
 * the failure on that mailbox, the copy in its Sent folder. These are the emails of the
 * conversations the team keeps there; the workspace's other emails (notices to the team,
 * invitations) only note their failures (see sendWorkspaceEmail).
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
      const config = mailbox.smtpConfig(workspaceSender, receivedAddress);
      if (config) return { config, via: 'mailbox', mailbox };
    }
    // Its server, or the linked mailbox's (as that mailbox has it now)
    if (workspaceSender?.hasServer()) return { config: workspaceSender.getSmtpConfig(), via: 'workspace', mailbox: workspaceSender.sendingMailbox() };
    return { config: null, via: 'global', mailbox: null };
  }

  async send(sender: TicketEmailSender, params: SendEmailParams): Promise<SendEmailResult> {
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
    // Only an email that went out; SaveSentCopy never throws, so the send's outcome stays as it is
    if (result.success && sentMessage && mailbox.saveSentCopy && this.saveSentCopy) {
      await this.saveSentCopy.execute({ mailbox, ...sentMessage, to: params.to, subject: params.subject });
    }
    return { ...result, via: sender.via, mailboxId: mailbox.getId() };
  }
}
