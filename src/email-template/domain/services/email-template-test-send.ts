import { EmailService, SendEmailParams, SendEmailResult } from '../../../email/domain/email.service';
import { SendTicketEmail, TicketEmailSender } from '../../../email/domain/services/ticket-email-send';
import { MailboxRepository } from '../../../mailbox/domain/repositories/mailbox.repository';
import { WorkspaceEmailSenderRepository } from '../../../workspace/domain/repositories/workspace-email-sender.repository';

export interface SendEmailTemplateTestProps {
  workspaceId: string;
  /** The address whose own texts are being tested; null for the workspace's texts. */
  mailboxId: string | null;
  params: SendEmailParams;
}

/** Whose mail server a test went out through, as the settings name them */
export type TemplateTestServer = 'address' | 'workspace-sender' | 'installation';

export interface TemplateTestOutcome {
  result: SendEmailResult;
  /** Null when nothing could be sent: the address cannot send (see result.cannotSend) */
  server: TemplateTestServer | null;
  /** The server's host; null for the installation's service */
  host: string | null;
  /** The From it went out with; null when the installation's service sets it */
  from: string | null;
}

/**
 * Sends a template's test the way its real emails go out: as that mailbox when it sends on its
 * own, else as the workspace sender, else as the installation. So a workspace with a sender of
 * its own can test without the installation having email. A test leaves no trace on the mailbox:
 * neither a send error (nor clears one a real email left) nor a copy in its Sent folder; its
 * outcome is only told to whoever sent it, and kept in the audit log.
 */
export class SendEmailTemplateTest {
  constructor(
    private readonly globalService: EmailService,
    private readonly mailboxes: MailboxRepository,
    private readonly senders: WorkspaceEmailSenderRepository,
  ) {}

  async execute(props: SendEmailTemplateTestProps): Promise<TemplateTestOutcome> {
    const ticketEmail = new SendTicketEmail(this.globalService, this.mailboxes, this.senders);
    const sender = await ticketEmail.resolve(props.workspaceId, props.mailboxId);
    // Sent through the same server and account, but not as the mailbox's own email
    const result = await ticketEmail.send({ ...sender, mailbox: null }, props.params);
    return { result, server: serverOf(sender), host: sender.config?.host ?? null, from: sender.config?.from ?? null };
  }
}

/** Whose server it went through: the address's own, the workspace sender's, or the installation's */
function serverOf(sender: TicketEmailSender): TemplateTestServer | null {
  if (sender.cannotSend) return null;
  if (sender.via === 'mailbox') return 'address';
  return sender.config ? 'workspace-sender' : 'installation';
}
