import { escapeAttr, escapeHtml } from '../../shared/domain/sanitize-html';
import { MatrixMessageContent } from './matrix-client';
import { MatrixNoticeFile, matrixFileKind } from './matrix-notice-files';

/** One notice, already in the room's language. */
export interface MatrixNotice {
  icon: string;
  /** "New ticket TK-12", "TK-12 assigned to Ana"… */
  headline: string;
  /** The ticket's subject; empty for a notice that is not about a ticket. */
  subject: string;
  /** Short facts, shown on one line: "Priority: high", "Customer: Bob". */
  details: string[];
  /** The start of the ticket's or reply's text, plain; only when the room includes text. */
  excerpt?: string | null;
  link: { url: string; label: string };
}

/**
 * The message for a notice: plain body plus HTML, replying to the ticket's first notice when there
 * is one, and asking clients not to preview the link (it would show the login page in every notice).
 *
 * It is an m.text, not an m.notice: the default push rule `.m.rule.suppress_notices` silences every
 * m.notice, mentions included, so the person would never be notified. And it is a plain reply, not
 * a thread answer: Element keeps thread answers out of the room's timeline, where they go unseen.
 */
export function matrixNoticeContent(notice: MatrixNotice, replyToEventId: string | null): MatrixMessageContent {
  const details = notice.details.filter(Boolean).join(' · ');
  const body = [
    `${notice.icon} ${notice.headline}${notice.subject ? ` · ${notice.subject}` : ''}`,
    details,
    ...(notice.excerpt ? [notice.excerpt.split('\n').map((line) => `> ${line}`).join('\n')] : []),
    notice.link.url,
  ].filter(Boolean).join('\n');

  const html = [
    `${notice.icon} <b>${escapeHtml(notice.headline)}</b>${notice.subject ? ` · ${escapeHtml(notice.subject)}` : ''}`,
    details && escapeHtml(details),
    notice.excerpt ? `<blockquote>${escapeHtml(notice.excerpt).replace(/\n/g, '<br>')}</blockquote>` : '',
    `<a href="${escapeAttr(notice.link.url)}">${escapeHtml(notice.link.label)}</a>`,
  ].filter(Boolean).join('<br>');

  return {
    msgtype: 'm.text',
    body,
    format: 'org.matrix.custom.html',
    formatted_body: html,
    'com.beeper.linkpreviews': [],
    ...replyingTo(replyToEventId),
  };
}

/** A file already uploaded to the homeserver (mxc://…), as an image or a file message replying to the ticket's first notice. */
export function matrixFileContent(file: MatrixNoticeFile, contentUri: string, replyToEventId: string | null): MatrixMessageContent {
  return {
    msgtype: matrixFileKind(file.mimeType) === 'image' ? 'm.image' : 'm.file',
    body: file.name,
    filename: file.name,
    url: contentUri,
    info: { mimetype: file.mimeType, size: file.size },
    ...replyingTo(replyToEventId),
  };
}

/** A short m.notice replying to the ticket's first notice (a file that could not be sent): seen, but it does not notify. */
export function matrixReplyNoteContent(text: string, replyToEventId: string | null): MatrixMessageContent {
  return { msgtype: 'm.notice', body: text, ...replyingTo(replyToEventId) };
}

function replyingTo(eventId: string | null): MatrixMessageContent {
  if (!eventId) return {};
  return { 'm.relates_to': { 'm.in_reply_to': { event_id: eventId } } };
}
