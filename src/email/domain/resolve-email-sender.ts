import { Logger } from '@nestjs/common';
import { EmailService, SendEmailParams, SendEmailResult } from './email.service';
import { WorkspaceEmailSender } from '../../workspace/domain/entities/workspace-email-sender';
import { sendViaWorkspaceSmtp } from './workspace-email-send';
import { isUndeliverableOnly, sendToDeliverable } from './send-to-deliverable';
import { MailboxRepository } from '../../mailbox/domain/repositories/mailbox.repository';
import { RecordMailboxSend } from '../../mailbox/domain/services/mailbox-record-send';

const logger = new Logger('ResolveEmailSender');

/**
 * Sends an email of the workspace (a notice to the team, an invitation) with its sender, else
 * with the installation. Through a sender linked to a mailbox, the send is that mailbox's: given
 * the mailboxes, its failure is noted on the mailbox and cleared by the next send that works. No
 * copy is saved in its Sent folder: these emails are not the mailbox's conversations.
 */
export async function sendWorkspaceEmail(
  globalService: EmailService,
  sender: WorkspaceEmailSender | null,
  params: SendEmailParams,
  mailboxes?: Pick<MailboxRepository, 'updateSendState'>,
): Promise<SendEmailResult> {
  // A sender with no server to send with (linked to a mailbox that is gone) is no sender at all
  if (sender?.hasServer()) {
    // The linked mailbox's settings as they are now, or the server saved on the sender
    const config = sender.getSmtpConfig();
    // The message itself stays here: callers only report the outcome. Recipients whose domain
    // cannot receive email are left out, as the installation's service does
    const result = await sendToDeliverable(globalService.recipientCheck, params, async (checked) => {
      const { sentMessage: _sent, ...outcome } = await sendViaWorkspaceSmtp(config, { ...checked, from: config.from });
      return outcome;
    });
    if (isUndeliverableOnly(result)) return { ...result, via: 'workspace', ...(sender.sendingMailbox() && { mailboxId: sender.sendingMailbox()!.getId() }) };
    if (!result.success) {
      logger.error(`Workspace SMTP failed for ${config.from}, email not sent`);
    }
    const mailbox = sender.sendingMailbox();
    if (!mailbox) return { ...result, via: 'workspace' };
    if (mailboxes) await new RecordMailboxSend(mailboxes).execute({ mailbox, result });
    return { ...result, via: 'workspace', mailboxId: mailbox.getId() };
  }
  return { ...(await globalService.send(params)), via: 'global' };
}
