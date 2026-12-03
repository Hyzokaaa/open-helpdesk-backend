import { TicketCustomerNotice } from '../../ticket/domain/enums/ticket-customer-notice.enum';

/**
 * The emails a workspace can word its own way: the ones its customers get about their tickets,
 * named as the customer notices (TicketCustomerNotice), so a template and a muted kind say the same.
 */
export type EmailTemplateKind = TicketCustomerNotice;

export const EMAIL_TEMPLATE_KINDS: EmailTemplateKind[] = [
  TicketCustomerNotice.RECEIVED,
  TicketCustomerNotice.REPLY,
  TicketCustomerNotice.STATUS_CHANGED,
  TicketCustomerNotice.REOPENED,
  TicketCustomerNotice.SATISFACTION_SURVEY,
];

export function isEmailTemplateKind(value: string): value is EmailTemplateKind {
  return (EMAIL_TEMPLATE_KINDS as string[]).includes(value);
}

/**
 * What can be written. The team's reply keeps its subject ("Re: …", so the thread holds) and only
 * gets a text before and after the agent's message; the others get a subject, a headline (the big
 * title of the email) and a text. The frame (ticket panel, button, survey question) stays.
 */
export type EmailTemplateField = 'subject' | 'headline' | 'body' | 'before' | 'after';

export function fieldsOf(kind: EmailTemplateKind): EmailTemplateField[] {
  return kind === TicketCustomerNotice.REPLY ? ['before', 'after'] : ['subject', 'headline', 'body'];
}

/** One line, no formatting. */
export const SINGLE_LINE_FIELDS: EmailTemplateField[] = ['subject', 'headline'];

export const FIELD_LIMITS: Record<EmailTemplateField, number> = {
  subject: 200,
  headline: 150,
  body: 10000,
  before: 10000,
  after: 10000,
};

export type EmailTemplateTexts = Partial<Record<EmailTemplateField, string | null>>;
