import { t } from './i18n';
import { customSubject, dataTableHtml, emailLayout, formattedTextHtml, headlineHtml, ratingLinksHtml, strongHtml, subheadingHtml, ticketFooter, ticketRows, workspaceBrand } from './base.template';
import { singleLineText } from '../../shared/domain/sanitize-plain-text';
import type { CustomEmailText } from '../../email-template/domain/email-template-render';

interface Data {
  ticketName: string;
  /** The ticket's reference (TK-000042); the first row of the data panel. */
  ticketNumber?: string;
  workspaceName: string;
  surveyBaseUrl: string;
  /** The workspace's own wording (see email-template); a part left out keeps the app's text. */
  custom?: CustomEmailText | null;
  /** The workspace's footer lines (phone, website, hours), already HTML. */
  footerExtra?: string[];
  lang: string;
}

export class CsatSurveyTemplate {
  subject(data: Data): string {
    if (data.custom?.subject) return singleLineText(customSubject(data.custom.subject, data.ticketNumber));
    return singleLineText(`[${data.workspaceName}] ${t('csat.subject', data.lang)}`);
  }

  html(data: Data): string {
    return emailLayout(data.lang, [
      headlineHtml(data.custom?.headlineHtml ?? t('csat.title', data.lang), data.custom?.bodyHtml ? undefined : t('csat.body', data.lang, { ticketName: strongHtml(data.ticketName) })),
      data.custom?.bodyHtml ? formattedTextHtml(data.custom.bodyHtml) : '',
      data.ticketNumber ? dataTableHtml(ticketRows(data.lang, data.ticketNumber, data.ticketName)) : '',
      subheadingHtml(t('csat.question', data.lang))
        + ratingLinksHtml([
          { url: `${data.surveyBaseUrl}/good`, face: '&#128578;', label: t('csat.good', data.lang), tone: 'success' },
          { url: `${data.surveyBaseUrl}/neutral`, face: '&#128528;', label: t('csat.neutral', data.lang), tone: 'neutral' },
          { url: `${data.surveyBaseUrl}/bad`, face: '&#128577;', label: t('csat.bad', data.lang), tone: 'danger' },
        ]),
    ], {
      brand: workspaceBrand(data.workspaceName),
      footer: [...ticketFooter(data.lang, data.ticketNumber, t('email.why.participant', data.lang)), ...(data.footerExtra ?? [])],
    });
  }
}
