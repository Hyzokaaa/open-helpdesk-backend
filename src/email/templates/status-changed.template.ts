import { t } from './i18n';
import { LocalizedName, nameIn } from '../../shared/domain/localized-name';
import { customSubject, dataTableHtml, emailLayout, formattedTextHtml, headlineHtml, statusChangeHtml, strongHtml, ticketActionHtml, ticketFooter, ticketRows, workspaceBrand } from './base.template';
import { escapeHtml } from '../../shared/domain/sanitize-html';
import { singleLineText } from '../../shared/domain/sanitize-plain-text';
import type { CustomEmailText } from '../../email-template/domain/email-template-render';

interface Data {
  ticketName: string;
  /** The ticket's reference (TK-000042); the first row of the data panel. */
  ticketNumber?: string;
  /** Null when the reader cannot open the ticket (closed portal, no account): they reply by email */
  ticketUrl: string | null;
  oldStatus: string;
  newStatus: string;
  /** The statuses' names, read in `lang`; null words the behaviour. */
  oldStatusName?: LocalizedName | null;
  newStatusName?: LocalizedName | null;
  workspaceName: string;
  /** Whether a reply to this email reaches the ticket (a mailbox reads it). */
  canReply?: boolean;
  /** The workspace's own wording (see email-template); a part left out keeps the app's text. */
  custom?: CustomEmailText | null;
  /** The workspace's footer lines (phone, website, hours), already HTML. */
  footerExtra?: string[];
  lang: string;
}

function statusText(behaviour: string, localized: LocalizedName | null | undefined, lang: string): string {
  const name = localized ? nameIn(localized, lang) : null;
  return name ? escapeHtml(name) : t(`status.${behaviour}`, lang);
}

export class StatusChangedTemplate {
  subject(data: Data): string {
    if (data.custom?.subject) return singleLineText(customSubject(data.custom.subject, data.ticketNumber));
    return singleLineText(`[${data.workspaceName}] ${t('statusChanged.subject', data.lang)}: ${data.ticketName}`);
  }

  html(data: Data): string {
    return emailLayout(data.lang, [
      headlineHtml(data.custom?.headlineHtml ?? t('statusChanged.title', data.lang), data.custom?.bodyHtml ? undefined : t('statusChanged.body', data.lang, { ticketName: strongHtml(data.ticketName) })),
      data.custom?.bodyHtml ? formattedTextHtml(data.custom.bodyHtml) : '',
      dataTableHtml([
        ...ticketRows(data.lang, data.ticketNumber, data.ticketName),
        {
          label: t('email.fieldStatus', data.lang),
          value: statusChangeHtml(statusText(data.oldStatus, data.oldStatusName, data.lang), statusText(data.newStatus, data.newStatusName, data.lang)),
        },
      ]),
      ticketActionHtml(data.lang, data.ticketUrl, !!data.canReply),
    ], {
      replyMarker: data.canReply,
      brand: workspaceBrand(data.workspaceName),
      footer: [...ticketFooter(data.lang, data.ticketNumber, t('email.why.participant', data.lang)), ...(data.footerExtra ?? [])],
    });
  }
}
