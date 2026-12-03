import { t } from './i18n';
import { dataTableHtml, emailLayout, formattedTextHtml, messageHtml, noticeHtml, ticketActionHtml, ticketRows, workspaceBrand } from './base.template';
import { escapeHtml } from '../../shared/domain/sanitize-html';
import { singleLineText } from '../../shared/domain/sanitize-plain-text';
import { commentEmailBody } from '../domain/comment-email-body';
import type { CustomEmailText } from '../../email-template/domain/email-template-render';

export interface CommentEmailFile {
  name: string;
  size: number;
}

interface Data {
  ticketName: string;
  ticketNumber?: string;
  /** Null when the reader cannot open the ticket (closed portal, no account): they reply by email */
  ticketUrl: string | null;
  authorName: string;
  /** The comment as stored; sanitized here into the email body (see commentEmailBody). */
  commentContent: string;
  /** Files attached to the comment, listed by name; they are opened from the ticket. */
  files?: CommentEmailFile[];
  /** Whether a reply to this email reaches the ticket (a mailbox reads it). */
  canReply: boolean;
  /** Sent to admins and supervisors because nobody on the team owns or follows the ticket. */
  unattended?: boolean;
  /** Sent to a team member mentioned in the comment. */
  mentioned?: boolean;
  workspaceName: string;
  /** The workspace's own wording (see email-template); a part left out keeps the app's text. */
  custom?: CustomEmailText | null;
  /** The workspace's footer lines (phone, website, hours), already HTML. */
  footerExtra?: string[];
  lang: string;
}

function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export class NewCommentTemplate {
  subject(data: Data): string {
    const ref = data.ticketNumber ? ` — ${data.ticketNumber}` : '';
    return singleLineText(`[${data.workspaceName}] Re: ${data.ticketName}${ref}`);
  }

  /** The message comes first, right under the header, so the inbox preview shows its start. */
  html(data: Data): string {
    const files = (data.files ?? []).map((f) => ({ name: f.name, size: fileSize(f.size) }));
    const footerKey = data.canReply ? 'newComment.footer' : data.ticketUrl ? 'newComment.footerNoReply' : 'newComment.footerPlain';
    const workspace = escapeHtml(data.workspaceName);
    const notice = data.unattended
      ? noticeHtml(t('newComment.unattendedNotice', data.lang))
      : data.mentioned
        ? noticeHtml(t('newComment.mentionedNotice', data.lang, { authorName: escapeHtml(data.authorName) }), { tone: 'success' })
        : '';
    const why = data.unattended || data.mentioned
      ? t('email.why.team', data.lang, { workspaceName: workspace })
      : t('email.why.participant', data.lang);
    return emailLayout(data.lang, [
      data.custom?.beforeHtml ? formattedTextHtml(data.custom.beforeHtml) : '',
      messageHtml(escapeHtml(data.authorName), commentEmailBody(data.commentContent), files, t('newComment.files', data.lang)),
      data.custom?.afterHtml ? formattedTextHtml(data.custom.afterHtml) : '',
      notice,
      dataTableHtml(ticketRows(data.lang, data.ticketNumber, data.ticketName)),
      ticketActionHtml(data.lang, data.ticketUrl, data.canReply),
    ], {
      replyMarker: data.canReply,
      brand: workspaceBrand(data.workspaceName),
      footer: [t(footerKey, data.lang, { ticketNumber: escapeHtml(data.ticketNumber ?? ''), workspaceName: workspace }), why, ...(data.unattended || data.mentioned ? [] : data.footerExtra ?? [])],
    });
  }
}
