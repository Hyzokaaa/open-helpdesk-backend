import { EntityNotFoundError } from '../../../shared/domain/errors';
import { MailboxRepository } from '../../../mailbox/domain/repositories/mailbox.repository';
import { WorkspaceEmailSettings } from '../entities/workspace-email-settings';
import { WorkspaceEmailSettingsRepository } from '../repositories/email-template.repository';

/**
 * Whether one of the workspace's addresses uses its own texts. Turned off, they are kept unused;
 * turned on, each email keeps the workspace's template until the address's own one is written.
 */
export class SetMailboxOwnTemplates {
  constructor(
    private readonly settings: WorkspaceEmailSettingsRepository,
    private readonly mailboxes: MailboxRepository,
  ) {}

  async execute(props: { workspaceId: string; mailboxId: string; enabled: boolean }): Promise<boolean> {
    const mailbox = await this.mailboxes.findById(props.mailboxId);
    if (!mailbox || mailbox.workspaceId !== props.workspaceId) throw new EntityNotFoundError('Mailbox not found');
    const settings = (await this.settings.find(props.workspaceId)) ?? new WorkspaceEmailSettings({ workspaceId: props.workspaceId });
    const others = settings.mailboxesWithOwnTemplates.filter((id) => id !== props.mailboxId);
    const before = settings.mailboxesWithOwnTemplates.includes(props.mailboxId);
    settings.mailboxesWithOwnTemplates = props.enabled ? [...others, props.mailboxId] : others;
    await this.settings.save(settings);
    return before !== props.enabled;
  }
}
