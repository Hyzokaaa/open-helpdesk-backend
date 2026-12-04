import { MailWhileSuspended } from '../enums/mail-while-suspended.enum';

/**
 * When a workspace's activity in the last hour is worth telling the installation's admins about.
 * A workspace younger than NEW_WORKSPACE_DAYS gets the lower limits: abuse comes from new ones.
 */
export interface AbuseAlertLimits {
  enabled: boolean;
  /** Tickets opened from the app, the API or the portal (email is the customers' own doing) */
  ticketsPerHour: number;
  /** Emails to customers: confirmations, replies, status changes, reopenings and surveys */
  customerEmailsPerHour: number;
  newWorkspaceTicketsPerHour: number;
  newWorkspaceCustomerEmailsPerHour: number;
}

export const NEW_WORKSPACE_DAYS = 7;

export const DEFAULT_ABUSE_ALERT_LIMITS: AbuseAlertLimits = {
  enabled: true,
  ticketsPerHour: 60,
  customerEmailsPerHour: 100,
  newWorkspaceTicketsPerHour: 30,
  newWorkspaceCustomerEmailsPerHour: 50,
};

interface Props {
  id: string;
  mailWhileSuspended: MailWhileSuspended;
  abuseAlerts?: AbuseAlertLimits;
}

/** How the installation protects itself and others from misuse: suspensions, and alerts on suspicious activity. */
export class SystemSafetySettings {
  id: string;
  mailWhileSuspended: MailWhileSuspended;
  abuseAlerts: AbuseAlertLimits;

  constructor(props: Props) {
    this.id = props.id;
    this.mailWhileSuspended = props.mailWhileSuspended;
    this.abuseAlerts = { ...(props.abuseAlerts ?? DEFAULT_ABUSE_ALERT_LIMITS) };
  }

  /** Before an administrator chose anything: email received while suspended comes in without customer confirmations, and alerts are on. */
  static defaults(id: string): SystemSafetySettings {
    return new SystemSafetySettings({ id, mailWhileSuspended: MailWhileSuspended.QUIET });
  }
}
