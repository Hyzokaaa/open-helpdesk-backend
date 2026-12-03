import { EntityNotFoundError } from '../../../shared/domain/errors';
import { MailboxRepository } from '../repositories/mailbox.repository';
import { WorkspaceEmailSenderRepository } from '../../../workspace/domain/repositories/workspace-email-sender.repository';
import { copyMailboxServerToSender, senderLinksMailbox } from '../../../workspace/domain/workspace-email-sender-mailbox';

export interface DeleteMailboxResult {
  /** It was the workspace sender, which now sends with a copy of its server. */
  workspaceSenderCopied: boolean;
}

export class DeleteMailbox {
  constructor(
    private readonly repository: MailboxRepository,
    private readonly senders: WorkspaceEmailSenderRepository,
  ) {}

  async execute(id: string): Promise<DeleteMailboxResult> {
    const mailbox = await this.repository.findById(id);
    if (!mailbox) throw new EntityNotFoundError('Mailbox not found');

    // The workspace sender linked to it keeps sending: it becomes a server of its own with a copy
    // of the mailbox's settings, saved before the mailbox goes so nothing is lost on the way
    let workspaceSenderCopied = false;
    if (mailbox.workspaceId) {
      const sender = await this.senders.findByWorkspaceId(mailbox.workspaceId);
      if (sender && senderLinksMailbox(sender, mailbox.getId())) {
        copyMailboxServerToSender(sender, mailbox);
        await this.senders.update(sender);
        workspaceSenderCopied = true;
      }
    }

    await this.repository.delete(id);
    return { workspaceSenderCopied };
  }
}
