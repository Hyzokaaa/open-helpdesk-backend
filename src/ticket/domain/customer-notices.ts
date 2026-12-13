import { DomainValidationError } from '../../shared/domain/errors';
import { TicketCustomerNotice } from './enums/ticket-customer-notice.enum';

/**
 * Who decided what the customer side does not get, and when (ISO instant). `automatic-sender`:
 * the email that opened the ticket was written by a machine (see AutomaticEmailReason), and the
 * helpdesk never answers one.
 */
export interface CustomerNoticesSetBy {
  by: 'mailbox' | 'rule' | 'agent' | 'import' | 'automatic-sender';
  /** What people know it by: the mailbox address, the rule name, the agent's name; for an automatic sender, why it is one (`auto-submitted`…). */
  label?: string;
  /** The mailbox, rule or user it came from. */
  id?: string;
  at: string;
}

/**
 * Which emails the customer side of a ticket does not get. On a mailbox it is the template for the
 * tickets it opens; on a ticket it is the copy taken when it was created, which can be changed
 * there. `'all'` is nothing at all, also the kinds added in the future.
 */
export interface CustomerNotices {
  muted: TicketCustomerNotice[] | 'all';
  /**
   * The ways that are off for every kind (an email rule's notifications, or the ticket). Present:
   * a notice goes out only when both its kind and its way are on, in the app too. Absent (written
   * before the ways existed, or by a mailbox): the muted kinds are emails only, and the app is
   * never touched.
   */
  mutedChannels?: CustomerNoticeChannel[];
  setBy?: CustomerNoticesSetBy;
}

/** The ways the customer side hears of a ticket. */
export enum CustomerNoticeChannel {
  IN_APP = 'inApp',
  EMAIL = 'email',
}

export const ALL_CUSTOMER_CHANNELS = Object.values(CustomerNoticeChannel) as CustomerNoticeChannel[];

export const ALL_CUSTOMER_NOTICES = Object.values(TicketCustomerNotice) as TicketCustomerNotice[];

/**
 * What a viewer may read of a ticket's choice: the team sees who decided it (a rule's name, an
 * agent, a mailbox); the customer side only what is muted.
 */
export function customerNoticesForViewer(notices: CustomerNotices, isTeam: boolean): CustomerNotices {
  return isTeam ? notices : { muted: notices.muted, ...(notices.mutedChannels && { mutedChannels: notices.mutedChannels }) };
}

/** Everything on. */
export function noCustomerNoticesMuted(): CustomerNotices {
  return { muted: [] };
}

/** Whether nothing is muted at all. */
export function hasNoMutedNotices(notices: CustomerNotices): boolean {
  return notices.muted !== 'all' && notices.muted.length === 0 && !notices.mutedChannels?.length;
}

/**
 * Whether this kind of email to the customer side is muted. Without a kind, only `'all'` counts:
 * an email nobody classified is still a customer email when the ticket gets none.
 */
export function isCustomerNoticeMuted(
  notices: CustomerNotices | null | undefined,
  kind?: TicketCustomerNotice | null,
  channel: CustomerNoticeChannel = CustomerNoticeChannel.EMAIL,
): boolean {
  if (!notices) return false;
  // Without ways, what is muted are emails
  if (notices.mutedChannels === undefined && channel !== CustomerNoticeChannel.EMAIL) return false;
  if (notices.mutedChannels?.includes(channel)) return true;
  if (notices.muted === 'all') return true;
  return !!kind && notices.muted.includes(kind);
}

/** Whether no email at all goes to the customer side: every kind is off, or the email way is. */
export function stopsEveryEmail(notices: CustomerNotices | null | undefined): boolean {
  return !!notices && (notices.muted === 'all' || !!notices.mutedChannels?.includes(CustomerNoticeChannel.EMAIL));
}

/** The ways as asked for: known ones, each once, in their usual order. Throws on anything else. */
export function parseCustomerChannels(raw: unknown): CustomerNoticeChannel[] {
  if (!Array.isArray(raw)) throw new DomainValidationError('Customer notices: mutedChannels must be a list of ways');
  const unknown = raw.filter((c) => !ALL_CUSTOMER_CHANNELS.includes(c as CustomerNoticeChannel));
  if (unknown.length > 0) throw new DomainValidationError(`Unknown way of telling the customer: ${unknown.map(String).join(', ')}`);
  return ALL_CUSTOMER_CHANNELS.filter((c) => raw.includes(c));
}

/** Whether both mute the same emails (who set them aside). Lists compare as sets. */
export function sameMutedNotices(a: CustomerNotices, b: CustomerNotices): boolean {
  if (!sameList(a.mutedChannels, b.mutedChannels)) return false;
  if (a.muted === 'all' || b.muted === 'all') return a.muted === b.muted;
  return sameList(a.muted, b.muted);
}

/**
 * Whether a ticket's choice still comes from its mailbox: the mailbox set it, or nothing did. A
 * choice a rule, an agent or an import made is the ticket's own, and a mailbox change never
 * overrides it.
 */
export function followsMailbox(notices: CustomerNotices | null | undefined): boolean {
  return !notices?.setBy || notices.setBy.by === 'mailbox';
}

/** The muted kinds as asked for: `'all'` or known kinds, each once, in their usual order. Throws on anything else. */
export function parseMutedNotices(raw: unknown): TicketCustomerNotice[] | 'all' {
  if (raw === 'all') return 'all';
  if (!Array.isArray(raw)) throw new DomainValidationError('Customer emails: muted must be "all" or a list of kinds');
  const unknown = raw.filter((k) => !ALL_CUSTOMER_NOTICES.includes(k as TicketCustomerNotice));
  if (unknown.length > 0) throw new DomainValidationError(`Unknown kind of customer email: ${unknown.map(String).join(', ')}`);
  return ALL_CUSTOMER_NOTICES.filter((k) => raw.includes(k));
}

/**
 * Whatever was stored or imported, as a valid value: unknown kinds dropped, repeats removed, a
 * broken value read as everything on. Never throws.
 */
export function cleanCustomerNotices(raw: unknown): CustomerNotices {
  if (!raw || typeof raw !== 'object') return noCustomerNoticesMuted();
  const value = raw as { muted?: unknown; mutedChannels?: unknown; setBy?: unknown };
  const muted = value.muted === 'all'
    ? 'all'
    : Array.isArray(value.muted) ? ALL_CUSTOMER_NOTICES.filter((k) => (value.muted as unknown[]).includes(k)) : [];
  const setBy = cleanSetBy(value.setBy);
  const mutedChannels = Array.isArray(value.mutedChannels) ? ALL_CUSTOMER_CHANNELS.filter((c) => (value.mutedChannels as unknown[]).includes(c)) : null;
  return { muted, ...(mutedChannels && { mutedChannels }), ...(setBy && { setBy }) };
}

function cleanSetBy(raw: unknown): CustomerNoticesSetBy | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (!['mailbox', 'rule', 'agent', 'import', 'automatic-sender'].includes(value.by as string)) return null;
  return {
    by: value.by as CustomerNoticesSetBy['by'],
    ...(typeof value.label === 'string' && value.label && { label: value.label }),
    ...(typeof value.id === 'string' && value.id && { id: value.id }),
    at: typeof value.at === 'string' ? value.at : new Date(0).toISOString(),
  };
}

/** Absent and present are told apart: without ways only emails are muted. */
function sameList(a: string[] | undefined, b: string[] | undefined): boolean {
  if (!a || !b) return a === b;
  return a.length === b.length && a.every((item) => b.includes(item));
}
