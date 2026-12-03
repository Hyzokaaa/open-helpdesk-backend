import { t } from './i18n';
import { customSubject, dataTableHtml, emailLayout, formattedTextHtml, headlineHtml, noticeHtml, paragraphsHtml, strongHtml, ticketActionHtml, ticketFooter, ticketRows, workspaceBrand } from './base.template';
import { escapeHtml } from '../../shared/domain/sanitize-html';
import { singleLineText } from '../../shared/domain/sanitize-plain-text';
import type { CustomEmailText } from '../../email-template/domain/email-template-render';

interface Data {
  ticketName: string;
  /** The ticket's reference (TK-000042); the first row of the data panel. */
  ticketNumber?: string;
  /** Null when the reader cannot open the ticket (closed portal, no account): they reply by email */
  ticketUrl: string | null;
  workspaceName: string;
  /** Who reopened it, by name. */
  reopenedBy: string;
  /**
   * For the team: why and what is wrong. Left out for the requester, who only learns that it is
   * being worked on again (the note is the team's).
   */
  team?: { reason: string; note: string; previousResolver: string | null };
  /** Whether a reply to this email reaches the ticket (a mailbox reads it). */
  canReply?: boolean;
  /** The workspace's own wording (see email-template); a part left out keeps the app's text. */
  custom?: CustomEmailText | null;
  /** The workspace's footer lines (phone, website, hours), already HTML. */
  footerExtra?: string[];
  lang: string;
}

export class TicketReopenedTemplate {
  subject(data: Data): string {
    if (!data.team && data.custom?.subject) return singleLineText(customSubject(data.custom.subject, data.ticketNumber));
    const key = data.team ? 'ticketReopened.subject' : 'ticketReopened.subjectRequester';
    return singleLineText(`[${data.workspaceName}] ${t(key, data.lang)}: ${data.ticketName}`);
  }

  html(data: Data): string {
    const name = strongHtml(data.ticketName);
    const team = data.team;
    const workspace = escapeHtml(data.workspaceName);
    const body = team
      ? [
        headlineHtml(t('ticketReopened.title', data.lang), t('ticketReopened.body', data.lang, { ticketName: name, name: escapeHtml(data.reopenedBy) })),
        team.previousResolver ? paragraphsHtml(t('ticketReopened.resolvedBy', data.lang, { name: escapeHtml(team.previousResolver) })) : '',
        // Why it was reopened, and the note on what is wrong, as written
        noticeHtml(`<span style="white-space: pre-wrap;">${escapeHtml(team.note)}</span>`, { label: escapeHtml(t(`reopenReason.${team.reason}`, data.lang)) }),
      ]
      : [
        headlineHtml(data.custom?.headlineHtml ?? t('ticketReopened.titleRequester', data.lang), data.custom?.bodyHtml ? undefined : t('ticketReopened.bodyRequester', data.lang, { ticketName: name })),
        data.custom?.bodyHtml ? formattedTextHtml(data.custom.bodyHtml) : '',
      ];
    return emailLayout(data.lang, [
      ...body,
      dataTableHtml(ticketRows(data.lang, data.ticketNumber, data.ticketName)),
      ticketActionHtml(data.lang, data.ticketUrl, !!data.canReply),
    ], {
      replyMarker: data.canReply,
      brand: workspaceBrand(data.workspaceName),
      footer: [...ticketFooter(data.lang, data.ticketNumber, team ? t('email.why.team', data.lang, { workspaceName: workspace }) : t('email.why.participant', data.lang)), ...(team ? [] : data.footerExtra ?? [])],
    });
  }
}
