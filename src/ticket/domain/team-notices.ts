import { DomainValidationError } from '../../shared/domain/errors';
import { TeamNoticeChannel, TicketTeamNotice } from './enums/ticket-team-notice.enum';

/** Who turned the team's notices off, and when (ISO instant). */
export interface TeamNoticesSetBy {
  by: 'rule' | 'agent' | 'import';
  /** What people know it by: the rule's name, the agent's name. */
  label?: string;
  /** The rule or user it came from. */
  id?: string;
  at: string;
}

/**
 * What the team does not hear of a ticket: the events that are off (`'all'` is every one, also
 * the ones added later) and the ways that are off, for every event. A notice goes out only when
 * both its event and its way are on. Set when the ticket is created (an email rule), and it stays
 * until somebody changes it on the ticket. Only ever narrows: a person's own preferences and a
 * room's events still apply on top.
 */
export interface TeamNotices {
  muted: TicketTeamNotice[] | 'all';
  mutedChannels: TeamNoticeChannel[];
  setBy?: TeamNoticesSetBy;
}

export const ALL_TEAM_NOTICES = Object.values(TicketTeamNotice) as TicketTeamNotice[];
export const ALL_TEAM_CHANNELS = Object.values(TeamNoticeChannel) as TeamNoticeChannel[];

/** Everything on. */
export function noTeamNoticesMuted(): TeamNotices {
  return { muted: [], mutedChannels: [] };
}

/** Whether anything is off. */
export function mutesSomething(notices: Pick<TeamNotices, 'muted' | 'mutedChannels'>): boolean {
  return notices.muted === 'all' || notices.muted.length > 0 || notices.mutedChannels.length > 0;
}

/** Whether the "new ticket" notice is off, for everyone or on some way: somebody who would hear of the new ticket may not. */
export function newTicketNoticeOff(notices: TeamNotices): boolean {
  return notices.muted === 'all' || notices.muted.includes(TicketTeamNotice.CREATED) || notices.mutedChannels.length > 0;
}

/** Whether this notice is off on this way: its event is, or the way is. */
export function isTeamNoticeMuted(notices: TeamNotices | null | undefined, channel: TeamNoticeChannel, kind: TicketTeamNotice): boolean {
  if (!notices) return false;
  return notices.muted === 'all' || notices.muted.includes(kind) || notices.mutedChannels.includes(channel);
}

/**
 * The value as asked for: known events and ways, each once, in their usual order. Every way off
 * is every event off: there is nothing left to tell by. Throws on anything unknown.
 */
export function parseTeamNotices(rawMuted: unknown, rawChannels: unknown): Pick<TeamNotices, 'muted' | 'mutedChannels'> {
  const mutedChannels = parseList(rawChannels ?? [], ALL_TEAM_CHANNELS, 'way of telling the team');
  if (rawMuted === 'all' || mutedChannels.length === ALL_TEAM_CHANNELS.length) return { muted: 'all', mutedChannels: [] };
  return { muted: parseList(rawMuted ?? [], ALL_TEAM_NOTICES, 'team notice'), mutedChannels };
}

function parseList<T extends string>(raw: unknown, known: T[], what: string): T[] {
  if (!Array.isArray(raw)) throw new DomainValidationError(`Team notices: expected a list of ${what}s`);
  const unknown = raw.filter((item) => !known.includes(item as T));
  if (unknown.length > 0) throw new DomainValidationError(`Unknown ${what}: ${unknown.map(String).join(', ')}`);
  return known.filter((item) => raw.includes(item));
}

/** Two of them together: whatever either turns off. */
export function joinTeamNotices(a: Pick<TeamNotices, 'muted' | 'mutedChannels'>, b: Pick<TeamNotices, 'muted' | 'mutedChannels'>): Pick<TeamNotices, 'muted' | 'mutedChannels'> {
  if (a.muted === 'all' || b.muted === 'all') return { muted: 'all', mutedChannels: [] };
  return parseTeamNotices([...a.muted, ...b.muted], [...a.mutedChannels, ...b.mutedChannels]);
}

/** Whatever was stored or imported, as a valid value: unknown events and ways dropped, a broken value read as everything on. Never throws. */
export function cleanTeamNotices(raw: unknown): TeamNotices {
  if (!raw || typeof raw !== 'object') return noTeamNoticesMuted();
  const value = raw as { muted?: unknown; mutedChannels?: unknown; setBy?: unknown };
  const channels = Array.isArray(value.mutedChannels) ? ALL_TEAM_CHANNELS.filter((c) => (value.mutedChannels as unknown[]).includes(c)) : [];
  const events = value.muted === 'all' ? 'all' : Array.isArray(value.muted) ? ALL_TEAM_NOTICES.filter((k) => (value.muted as unknown[]).includes(k)) : [];
  const setBy = cleanSetBy(value.setBy);
  return { ...parseTeamNotices(events, channels), ...(setBy && { setBy }) };
}

function cleanSetBy(raw: unknown): TeamNoticesSetBy | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (!['rule', 'agent', 'import'].includes(value.by as string)) return null;
  return {
    by: value.by as TeamNoticesSetBy['by'],
    ...(typeof value.label === 'string' && value.label && { label: value.label }),
    ...(typeof value.id === 'string' && value.id && { id: value.id }),
    at: typeof value.at === 'string' ? value.at : new Date(0).toISOString(),
  };
}
