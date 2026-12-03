import { t } from '../templates/i18n';
import type { EmailTemplateValues } from '../../email-template/domain/email-template-variables';

interface Props {
  /** Who gets it: their name, or the start of their address when they have none. */
  recipient: { firstName?: string | null; lastName?: string | null; email: string } | null;
  ticket: { priority?: string | null; status?: string | null } | null;
  ticketTitle: string;
  ticketReference?: string | null;
  ticketUrl?: string | null;
  workspaceName: string;
  mailboxAddress?: string | null;
  /** The status as the reader reads it, when the email knows it better (a custom status's name). */
  statusName?: string | null;
  agentName?: string | null;
  lang: string;
}

/** The values a workspace's wording can use ({{customer_name}}…), for one customer email. */
export function customerTemplateValues(props: Props): EmailTemplateValues {
  const name = props.recipient ? `${props.recipient.firstName ?? ''} ${props.recipient.lastName ?? ''}`.trim() || props.recipient.email.split('@')[0] : null;
  const status = props.statusName ?? (props.ticket?.status ? t(`status.${props.ticket.status}`, props.lang) : null);
  return {
    customer_name: name,
    ticket_reference: props.ticketReference ?? null,
    ticket_title: props.ticketTitle,
    workspace_name: props.workspaceName,
    mailbox_address: props.mailboxAddress ?? null,
    ticket_link: props.ticketUrl ?? null,
    status,
    priority: props.ticket?.priority ? t(`priority.${props.ticket.priority}`, props.lang) : null,
    agent_name: props.agentName ?? null,
  };
}
