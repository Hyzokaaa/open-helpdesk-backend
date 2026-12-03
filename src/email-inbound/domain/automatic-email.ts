/**
 * Whether an inbound email was written by a machine: an out-of-office reply, a bounce, a mailing
 * list, a robot's report. Such an email is still taken (an abuse report from a robot matters), but
 * the helpdesk never answers it: answering a robot is how mail loops start.
 */
import { AutomaticEmailReason } from './enums/automatic-email-reason.enum';

/** The headers of an email by lower-case name, each with every value it came with. */
export type EmailHeaders = Map<string, string[]>;

const AUTOMATIC_PRECEDENCE = new Set(['bulk', 'junk', 'list', 'auto_reply']);
const MAIL_SYSTEM_SENDERS = new Set(['mailer-daemon', 'postmaster']);

/** Why the email is automatic, by the first sign found; null when a person wrote it. */
export function automaticEmailReason(headers: EmailHeaders, fromAddress: string): AutomaticEmailReason | null {
  const values = (name: string) => headers.get(name) ?? [];
  // "auto-replied; owner-email=..." counts by its first word
  const keyword = (value: string) => value.split(';')[0].trim().toLowerCase();

  if (values('auto-submitted').some((v) => keyword(v) !== 'no')) return AutomaticEmailReason.AUTO_SUBMITTED;
  if (values('precedence').some((v) => AUTOMATIC_PRECEDENCE.has(keyword(v)))) return AutomaticEmailReason.PRECEDENCE;
  if (headers.has('x-autoreply') || headers.has('x-autorespond')) return AutomaticEmailReason.X_AUTOREPLY;
  if (values('return-path').some((v) => v.replace(/[<>\s]/g, '') === '')) return AutomaticEmailReason.NULL_RETURN_PATH;
  const local = fromAddress.trim().toLowerCase().split('@')[0];
  if (MAIL_SYSTEM_SENDERS.has(local)) return AutomaticEmailReason.MAIL_SYSTEM;
  return null;
}

/**
 * The top-level headers of a raw message (up to the first empty line), unfolded, by lower-case
 * name. Only what is needed to tell a machine's email: no decoding of encoded words.
 */
export function readEmailHeaders(raw: string): EmailHeaders {
  const end = raw.search(/\r?\n\r?\n/);
  const block = end === -1 ? raw : raw.slice(0, end);
  const headers: EmailHeaders = new Map();
  // A line that starts with a space or a tab goes on with the header above it
  for (const line of block.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    const name = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    headers.set(name, [...(headers.get(name) ?? []), value]);
  }
  return headers;
}
