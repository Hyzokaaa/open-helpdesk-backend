import { t } from '../../email/templates/i18n';
import { escapeHtml } from '../../shared/domain/sanitize-html';
import { TicketCustomerNotice } from '../../ticket/domain/enums/ticket-customer-notice.enum';
import { EmailTemplateKind, EmailTemplateTexts } from './email-template-kind';

/** The languages the app writes its emails in; a template can be written in any of them. */
export const EMAIL_TEMPLATE_LANGUAGES = ['en', 'es'];

/** The base language a reader's language falls to (en-GB → en). */
export function baseLanguage(lang: string | null | undefined): string {
  return (lang ?? 'en').slice(0, 2).toLowerCase();
}

const TITLE = '\u0001';

/** A translation as a paragraph, with the ticket's title in bold where the text names it. */
function paragraph(key: string, lang: string): string {
  const text = escapeHtml(t(key, lang, { ticketName: TITLE }));
  return `<p>${text.replace(TITLE, '<strong>{{ticket_title}}</strong>')}</p>`;
}

/**
 * The app's own wording of each email as a template: what the editor starts from and the preview
 * shows when nothing is written. Sending without a template keeps the app's emails as they are.
 */
export function builtinTexts(kind: EmailTemplateKind, lang: string): EmailTemplateTexts {
  switch (kind) {
    case TicketCustomerNotice.RECEIVED:
      return {
        subject: `${t('ticketConfirmation.subject', lang)}: {{ticket_title}}`,
        headline: t('ticketConfirmation.title', lang),
        body: paragraph('ticketConfirmation.body', lang),
      };
    case TicketCustomerNotice.REPLY:
      return { before: null, after: null };
    case TicketCustomerNotice.STATUS_CHANGED:
      return {
        subject: `[{{workspace_name}}] ${t('statusChanged.subject', lang)}: {{ticket_title}}`,
        headline: t('statusChanged.title', lang),
        body: paragraph('statusChanged.body', lang),
      };
    case TicketCustomerNotice.REOPENED:
      return {
        subject: `[{{workspace_name}}] ${t('ticketReopened.subjectRequester', lang)}: {{ticket_title}}`,
        headline: t('ticketReopened.titleRequester', lang),
        body: paragraph('ticketReopened.bodyRequester', lang),
      };
    case TicketCustomerNotice.SATISFACTION_SURVEY:
      return {
        subject: `[{{workspace_name}}] ${t('csat.subject', lang)}`,
        headline: t('csat.title', lang),
        body: paragraph('csat.body', lang),
      };
  }
}
