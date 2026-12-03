import { t } from './i18n';
import { actionButtonHtml, customSubject, dataTableHtml, formattedTextHtml, emailLayout, headlineHtml, paragraphsHtml, secondaryHtml, ticketActionHtml, ticketFooter, ticketRows, workspaceBrand } from './base.template';
import { singleLineText } from '../../shared/domain/sanitize-plain-text';
import type { CustomEmailText } from '../../email-template/domain/email-template-render';

interface Data {
  ticketName: string;
  /** The ticket's reference (TK-000042); in the subject so a reply without headers still finds it. */
  ticketNumber?: string;
  /** Where to follow the ticket; null when the reader cannot open it (closed portal, no account) */
  ticketUrl: string | null;
  /** Whether a reply to this email reaches the ticket (a mailbox reads it). */
  canReply?: boolean;
  /** The workspace the ticket was opened in: it heads the email. */
  workspaceName?: string;
  /** The workspace's own wording (see email-template); a part left out keeps the app's text. */
  custom?: CustomEmailText | null;
  /** The workspace's footer lines (phone, website, hours), already HTML. */
  footerExtra?: string[];
  lang: string;
}

export class TicketConfirmationTemplate {
  subject(data: Data): string {
    if (data.custom?.subject) return singleLineText(customSubject(data.custom.subject, data.ticketNumber));
    const ref = data.ticketNumber ? ` — ${data.ticketNumber}` : '';
    return singleLineText(`${t('ticketConfirmation.subject', data.lang)}: ${data.ticketName}${ref}`);
  }

  html(data: Data): string {
    const action = data.ticketUrl
      ? [paragraphsHtml(t('ticketConfirmation.trackInfo', data.lang)), actionButtonHtml(data.ticketUrl, t('ticketConfirmation.button', data.lang))]
      : [ticketActionHtml(data.lang, null, !!data.canReply)];
    return emailLayout(data.lang, [
      headlineHtml(data.custom?.headlineHtml ?? t('ticketConfirmation.title', data.lang), data.custom?.bodyHtml ? undefined : t('ticketConfirmation.body', data.lang)),
      data.custom?.bodyHtml ? formattedTextHtml(data.custom.bodyHtml) : '',
      dataTableHtml(ticketRows(data.lang, data.ticketNumber, data.ticketName, t('ticketConfirmation.fieldTitle', data.lang))),
      ...action,
      secondaryHtml(t('ticketConfirmation.updates', data.lang)),
    ], {
      replyMarker: data.canReply,
      brand: workspaceBrand(data.workspaceName),
      footer: [...ticketFooter(data.lang, data.ticketNumber, t('email.why.participant', data.lang)), ...(data.footerExtra ?? [])],
    });
  }
}
