import { htmlToPlainText } from '../../shared/domain/sanitize-plain-text';
import { replaceMentions } from './mention-markup';

/** Longest preview kept in audit metadata. */
export const COMMENT_PREVIEW_LENGTH = 300;

/**
 * A short, readable plain-text preview of a comment for audit metadata: mentions read as
 * `@Name`, the HTML is reduced to text and the result is truncated. Raw HTML never reaches
 * the audit log.
 */
export function commentPreview(content: string, maxLength = COMMENT_PREVIEW_LENGTH): string {
  return htmlToPlainText(replaceMentions(content, (name) => `@${name}`), maxLength);
}
