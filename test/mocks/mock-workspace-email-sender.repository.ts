import { WorkspaceEmailSender } from '../../src/workspace/domain/entities/workspace-email-sender';
import { WorkspaceEmailSenderRepository } from '../../src/workspace/domain/repositories/workspace-email-sender.repository';
import { MailboxRepository } from '../../src/mailbox/domain/repositories/mailbox.repository';
import { attachLinkedMailbox } from '../../src/workspace/domain/workspace-email-sender-mailbox';

/**
 * Keeps senders in memory. Given the mailboxes, it loads the linked one on every read, as the
 * TypeORM repository does, so a change on the mailbox counts for the sender at once.
 */
export class MockWorkspaceEmailSenderRepository implements WorkspaceEmailSenderRepository {
  private senders: WorkspaceEmailSender[] = [];

  constructor(private readonly mailboxes?: MailboxRepository) {}

  async create(sender: WorkspaceEmailSender): Promise<void> {
    this.senders.push(sender);
  }

  async findByWorkspaceId(workspaceId: string): Promise<WorkspaceEmailSender | null> {
    const sender = this.senders.find((s) => s.workspaceId === workspaceId) ?? null;
    if (sender) sender.mailbox = null;
    if (sender?.mailboxId && this.mailboxes) attachLinkedMailbox(sender, await this.mailboxes.findById(sender.mailboxId));
    return sender;
  }

  async update(sender: WorkspaceEmailSender): Promise<void> {
    const index = this.senders.findIndex((s) => s.getId() === sender.getId());
    if (index >= 0) this.senders[index] = sender;
  }

  async delete(workspaceId: string): Promise<void> {
    this.senders = this.senders.filter((s) => s.workspaceId !== workspaceId);
  }

  seed(sender: WorkspaceEmailSender): void {
    this.senders.push(sender);
  }
}
