import { Mailbox } from '../../../mailbox/domain/entities/mailbox';
import { MailboxRepository } from '../../../mailbox/domain/repositories/mailbox.repository';
import { MailboxType } from '../../../mailbox/domain/enums/mailbox-type.enum';
import { WorkspaceEmailSenderRepository } from '../../../workspace/domain/repositories/workspace-email-sender.repository';

/**
 * The mailbox a reply to a ticket email should go to: the one the ticket came through (also while
 * paused), or, for tickets opened in the app, the portal or the API, the mailbox the workspace
 * sender is linked to (so the reply goes where the email came from), else the workspace's oldest
 * active mailbox. Always the same one for every email of a ticket: never whichever the database
 * lists first. Null when the workspace reads no mailbox, so emails do not invite a reply nobody
 * would read.
 */
export class ResolveTicketReplyMailbox {
  constructor(
    private readonly mailboxRepository: MailboxRepository,
    private readonly senders?: WorkspaceEmailSenderRepository,
  ) {}

  async execute(props: { ticketMailboxId?: string | null; workspaceId: string }): Promise<Mailbox | null> {
    if (props.ticketMailboxId) {
      const own = await this.mailboxRepository.findById(props.ticketMailboxId);
      // Paused too: pausing only stops reading, and resuming since the pause reads what came meanwhile
      if (own && own.workspaceId === props.workspaceId) return own;
    }
    // Ids are ULIDs: in creation order, oldest first
    const active = (await this.mailboxRepository.findAllByWorkspaceId(props.workspaceId))
      .filter((m) => m.isActive)
      .sort((a, b) => a.getId().localeCompare(b.getId()));
    const linkedId = (await this.senders?.findByWorkspaceId(props.workspaceId))?.mailboxId;
    const linked = linkedId ? active.find((m) => m.getId() === linkedId) : undefined;
    return linked ?? active.find((m) => m.type === MailboxType.IMAP) ?? active[0] ?? null;
  }
}
