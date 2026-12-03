import { TicketCustomerNotice } from '../../ticket/domain/enums/ticket-customer-notice.enum';
import { EmailTemplateKind } from './email-template-kind';

/** The values a template can use, written {{name}}. */
export type EmailTemplateVariable =
  | 'customer_name'
  | 'ticket_reference'
  | 'ticket_title'
  | 'workspace_name'
  | 'mailbox_address'
  | 'ticket_link'
  | 'status'
  | 'priority'
  | 'agent_name';

export const EMAIL_TEMPLATE_VARIABLES: EmailTemplateVariable[] = [
  'customer_name', 'ticket_reference', 'ticket_title', 'workspace_name', 'mailbox_address',
  'ticket_link', 'status', 'priority', 'agent_name',
];

/**
 * Variables that exist but mean nothing in some emails: no agent has the ticket yet when it is
 * received. Written there they are refused, as an unknown one is.
 */
const NOT_IN: Partial<Record<EmailTemplateVariable, EmailTemplateKind[]>> = {
  agent_name: [TicketCustomerNotice.RECEIVED],
};

export function isVariable(name: string): name is EmailTemplateVariable {
  return (EMAIL_TEMPLATE_VARIABLES as string[]).includes(name);
}

export function variableAvailable(name: EmailTemplateVariable, kind: EmailTemplateKind): boolean {
  return !NOT_IN[name]?.includes(kind);
}

export type EmailTemplateValues = Partial<Record<EmailTemplateVariable, string | null>>;

/** {{name}}, with spaces inside allowed: {{ customer_name }}. */
export const VARIABLE_TOKEN = /\{\{\s*([^{}]*?)\s*\}\}/g;

/** The names written in a text, as written. */
export function variablesIn(text: string): string[] {
  return [...text.matchAll(VARIABLE_TOKEN)].map((m) => m[1]);
}

/** Made-up values for the preview and the test email, in the template's language when it matters. */
export function sampleValues(lang: string): Required<Record<EmailTemplateVariable, string>> {
  const es = lang.startsWith('es');
  return {
    customer_name: 'Jane Cooper',
    ticket_reference: 'TK-000042',
    ticket_title: es ? 'La impresora de la planta 3 no imprime' : 'The printer on floor 3 does not print',
    workspace_name: 'Acme Support',
    mailbox_address: 'support@acme-support.example',
    ticket_link: 'https://help.acme-support.example/portal/tickets/TK-000042',
    status: es ? 'En curso' : 'In progress',
    priority: es ? 'Alta' : 'High',
    agent_name: 'Carlos Ruiz',
  };
}
