import { IdGenerator } from '../../../shared/domain/id-generator';
import { DomainValidationError } from '../../../shared/domain/errors';
import { ensureMailPort } from '../../../shared/domain/mail-address';
import { ensureSavedPasswordStaysWithItsServer } from '../../../shared/domain/stored-password';
import { MailboxRepository } from '../../../mailbox/domain/repositories/mailbox.repository';
import { WorkspaceEmailSender } from '../entities/workspace-email-sender';
import { WorkspaceEmailSenderRepository } from '../repositories/workspace-email-sender.repository';
import { ensureCanBeWorkspaceSender, linkSenderToMailbox } from '../workspace-email-sender-mailbox';

export interface SaveWorkspaceEmailSenderProps {
  workspaceId: string;
  /**
   * One of the workspace's mailboxes that sends with its own server: the sender sends as it, with
   * its settings as they are at each email. Null or absent: the server below.
   */
  mailboxId?: string | null;
  smtpHost?: string;
  smtpPort?: number;
  smtpUser?: string;
  /** Empty (or absent) keeps the saved one, only for the same server and user. */
  smtpPass?: string;
  smtpFrom?: string;
  encryption?: string;
  fromName?: string | null;
  fromEmail?: string | null;
}

/** How the sender was before the change, for the audit: never its password. */
export interface WorkspaceEmailSenderSnapshot {
  mailbox: string | null;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpFrom: string;
  encryption: string;
  fromName: string | null;
  fromEmail: string | null;
}

export interface SaveWorkspaceEmailSenderResult {
  sender: WorkspaceEmailSender;
  before: WorkspaceEmailSenderSnapshot | null;
  passwordChanged: boolean;
}

export function senderSnapshot(sender: WorkspaceEmailSender): WorkspaceEmailSenderSnapshot {
  return {
    mailbox: sender.mailbox?.address ?? null,
    smtpHost: sender.smtpHost,
    smtpPort: sender.smtpPort,
    smtpUser: sender.smtpUser,
    smtpFrom: sender.smtpFrom,
    encryption: sender.encryption,
    fromName: sender.fromName,
    fromEmail: sender.fromEmail,
  };
}

/**
 * Sets the workspace sender: one of its mailboxes (a link to it), or a server of its own. Linking
 * keeps the server saved before as it was, so going back to it needs nothing typed again unless
 * it changes; a new sender linked from the start saves no server.
 */
export class SaveWorkspaceEmailSender {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly senders: WorkspaceEmailSenderRepository,
    private readonly mailboxes: MailboxRepository,
  ) {}

  async execute(props: SaveWorkspaceEmailSenderProps): Promise<SaveWorkspaceEmailSenderResult> {
    const existing = await this.senders.findByWorkspaceId(props.workspaceId);
    const before = existing ? senderSnapshot(existing) : null;

    if (props.mailboxId) {
      const mailbox = await this.mailboxes.findById(props.mailboxId);
      ensureCanBeWorkspaceSender(mailbox, props.workspaceId);
      const sender = existing ?? new WorkspaceEmailSender({
        id: this.idGenerator.create(),
        workspaceId: props.workspaceId,
        smtpHost: '',
        smtpPort: 587,
        smtpUser: '',
        smtpPass: '',
        smtpFrom: mailbox.address,
      });
      linkSenderToMailbox(sender, mailbox);
      if (existing) await this.senders.update(sender);
      else await this.senders.create(sender);
      return { sender, before, passwordChanged: false };
    }

    const host = props.smtpHost?.trim();
    const user = props.smtpUser ?? '';
    const from = props.smtpFrom?.trim();
    if (!host) throw new DomainValidationError('Fill in the SMTP server');
    ensureMailPort(props.smtpPort, 'The SMTP port');
    if (!from) throw new DomainValidationError('Fill in the address emails are sent from');
    const port = props.smtpPort as number;

    if (existing) {
      ensureSavedPasswordStaysWithItsServer(
        { host, user, password: props.smtpPass },
        { host: existing.smtpHost, user: existing.smtpUser, password: existing.smtpPass },
      );
      // A server of its own again: the link to the mailbox ends
      existing.mailboxId = null;
      existing.mailbox = null;
      existing.smtpHost = host;
      existing.smtpPort = port;
      existing.smtpUser = user;
      if (props.smtpPass) {
        existing.smtpPass = props.smtpPass;
        existing.smtpPassUnreadable = false;
      }
      existing.smtpFrom = from;
      if (props.encryption) existing.encryption = props.encryption;
      if (props.fromName !== undefined) existing.fromName = props.fromName || null;
      if (props.fromEmail !== undefined) existing.fromEmail = props.fromEmail || null;
      await this.senders.update(existing);
      return { sender: existing, before, passwordChanged: !!props.smtpPass };
    }

    const sender = new WorkspaceEmailSender({
      id: this.idGenerator.create(),
      workspaceId: props.workspaceId,
      smtpHost: host,
      smtpPort: port,
      smtpUser: user,
      smtpPass: props.smtpPass ?? '',
      smtpFrom: from,
      encryption: props.encryption,
      fromName: props.fromName,
      fromEmail: props.fromEmail,
    });
    await this.senders.create(sender);
    return { sender, before, passwordChanged: !!props.smtpPass };
  }
}
