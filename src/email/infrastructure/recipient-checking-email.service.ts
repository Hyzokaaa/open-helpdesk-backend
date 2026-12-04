import { EmailService, RecipientCheck, SendEmailParams, SendEmailResult } from '../domain/email.service';
import { sendToDeliverable } from '../domain/send-to-deliverable';

/**
 * The installation's email service, whatever its provider, sending only to recipients that can
 * receive email. It carries the check, so sends through a workspace's or a mailbox's own server
 * (SendTicketEmail, sendWorkspaceEmail) apply the same one.
 */
export class RecipientCheckingEmailService implements EmailService {
  constructor(
    private readonly inner: EmailService,
    readonly recipientCheck: RecipientCheck,
  ) {}

  send(params: SendEmailParams): Promise<SendEmailResult> {
    return sendToDeliverable(this.recipientCheck, params, (checked) => this.inner.send(checked));
  }
}
