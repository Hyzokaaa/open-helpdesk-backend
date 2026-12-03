import { Id } from '../../../shared/domain/id';

interface Props {
  id: string;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
  smtpPassUnreadable?: boolean;
  smtpFrom: string;
  encryption?: string;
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

export class SystemEmailSettings {
  readonly id: Id;
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  smtpPass: string;
  /** The saved password can no longer be read (the encryption key changed): it has to be entered again. */
  smtpPassUnreadable: boolean;
  smtpFrom: string;
  encryption: string;

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.smtpHost = props.smtpHost;
    this.smtpPort = props.smtpPort;
    this.smtpUser = props.smtpUser;
    this.smtpPass = props.smtpPass;
    this.smtpPassUnreadable = props.smtpPassUnreadable ?? false;
    this.smtpFrom = props.smtpFrom;
    this.encryption = props.encryption ?? 'tls';
  }

  getId(): string {
    return this.id.get();
  }

  getSmtpConfig(): SmtpConfig {
    return {
      host: this.smtpHost,
      port: this.smtpPort,
      user: this.smtpUser,
      pass: this.smtpPass,
      from: this.smtpFrom,
      secure: this.smtpPort === 465,
      encryption: this.encryption,
    };
  }
}
