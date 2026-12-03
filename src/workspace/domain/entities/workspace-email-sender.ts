import { Id } from '../../../shared/domain/id';
// Only the type: the mailbox entity imports this file for SmtpConfig
import type { Mailbox } from '../../../mailbox/domain/entities/mailbox';

interface Props {
  id: string;
  workspaceId: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
  smtpPassUnreadable?: boolean;
  smtpFrom: string;
  encryption?: string;
  fromName?: string | null;
  fromEmail?: string | null;
  mailboxId?: string | null;
  mailbox?: Mailbox | null;
}

export interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
  secure: boolean;
  encryption: string;
}

export class WorkspaceEmailSender {
  readonly id: Id;
  workspaceId: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
  /** The saved password can no longer be read (the encryption key changed): it has to be entered again. */
  smtpPassUnreadable: boolean;
  smtpFrom: string;
  encryption: string;
  fromName: string | null;
  fromEmail: string | null;
  /**
   * The workspace mailbox it sends as, through that mailbox's own server; null sends through the
   * server saved above. A link, not a copy: every email takes the mailbox's settings as they are then.
   * While linked, the server saved above is kept as it was, for going back to it.
   */
  mailboxId: string | null;
  /**
   * The linked mailbox, loaded with the sender, only while it can send for it (see
   * canBeWorkspaceSender); null when not linked, or when the link cannot send.
   */
  mailbox: Mailbox | null;

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.workspaceId = props.workspaceId;
    this.smtpHost = props.smtpHost;
    this.smtpPort = props.smtpPort;
    this.smtpUser = props.smtpUser;
    this.smtpPass = props.smtpPass;
    this.smtpPassUnreadable = props.smtpPassUnreadable ?? false;
    this.smtpFrom = props.smtpFrom;
    this.encryption = props.encryption ?? 'tls';
    this.fromName = props.fromName ?? null;
    this.fromEmail = props.fromEmail ?? null;
    this.mailboxId = props.mailboxId ?? null;
    this.mailbox = props.mailbox ?? null;
  }

  getId(): string {
    return this.id.get();
  }

  /**
   * Whether it has a server to send with: the linked mailbox's, or one saved here. Linked from the
   * start, nothing is saved here; should that mailbox not load, the installation sends instead.
   */
  hasServer(): boolean {
    return !!this.mailbox?.smtpConfig(null) || !!this.smtpHost?.trim();
  }

  /**
   * The mailbox whose server its emails go out through, while linked to one that can send; null
   * when it sends with the server saved here. A send through it counts as the mailbox's: its
   * failures are shown on that mailbox.
   */
  sendingMailbox(): Mailbox | null {
    return this.mailbox?.smtpConfig(null) ? this.mailbox : null;
  }

  /**
   * The SMTP settings its emails go out with: the linked mailbox's current ones (its server and
   * account, its name and main address as the From), else the server saved here. A link whose
   * mailbox could not be loaded falls back to what is saved, so it never stops every email at once.
   */
  getSmtpConfig(): SmtpConfig {
    const linked = this.mailbox?.smtpConfig(null);
    if (linked) return linked;

    const email = this.fromEmail || this.smtpFrom;
    const from = this.fromName ? `${this.fromName} <${email}>` : email;

    return {
      host: this.smtpHost,
      port: this.smtpPort,
      user: this.smtpUser,
      pass: this.smtpPass,
      from,
      secure: this.smtpPort === 465,
      encryption: this.encryption,
    };
  }
}
