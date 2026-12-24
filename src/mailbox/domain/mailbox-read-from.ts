import { DomainValidationError } from '../../shared/domain/errors';

/**
 * Where an IMAP search starts: the later of the last poll and the mailbox's "read from" moment.
 * Null (no poll yet, nothing set) reads the whole folder. IMAP SINCE only knows days, so every
 * message found must still pass `isReadable`.
 */
export function readSince(lastPollTime: Date | null, readFrom: Date | null): Date | null {
  if (!lastPollTime) return readFrom;
  if (!readFrom) return lastPollTime;
  return lastPollTime.getTime() >= readFrom.getTime() ? lastPollTime : readFrom;
}

/**
 * Whether a message the server returned may become a ticket: it arrived (its IMAP internal date)
 * at or after "read from". A message the server gave no date for is taken only when nothing is set.
 */
export function isReadable(internalDate: Date | null | undefined, readFrom: Date | null): boolean {
  if (!readFrom) return true;
  if (!internalDate || isNaN(internalDate.getTime())) return false;
  return internalDate.getTime() >= readFrom.getTime();
}

/**
 * Whether a message is old mail to the mailbox: it arrived before the mailbox was connected, so it is
 * read only because "read from" reaches further back. How late it is read does not count: mail that
 * waited out a pause, a suspension or a stopped server is not old. IMAP dates have no fractions of a
 * second, so the second it was connected in counts as after. Without either date, it is not old.
 */
export function arrivedBeforeConnecting(arrivedAt: Date | null | undefined, connectedAt: Date | null | undefined): boolean {
  if (!arrivedAt || !connectedAt) return false;
  return arrivedAt.getTime() < Math.floor(connectedAt.getTime() / 1000) * 1000;
}

/** A "read from" sent by a client: an ISO instant, null for everything, undefined to leave it. Throws on anything else. */
export function parseReadFrom(raw: string | null | undefined): Date | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || raw === '') return null;
  const date = new Date(raw);
  if (isNaN(date.getTime())) throw new DomainValidationError('Read emails from: not a valid date and time');
  return date;
}

/** How far ahead of the server's clock a "read from" may be: a browser clock a little fast, no more. */
export const READ_FROM_MAX_AHEAD_MS = 5 * 60 * 1000;

/** Refuses a "read from" in the future: the mailbox would read nothing until then and skip what arrives meanwhile. */
export function ensureReadFromNotInFuture(readFrom: Date | null | undefined, now: Date): void {
  if (!readFrom) return;
  if (readFrom.getTime() > now.getTime() + READ_FROM_MAX_AHEAD_MS) {
    throw new DomainValidationError('Read emails from: the date and time cannot be in the future');
  }
}

/**
 * "Read again since it was paused": from its last good poll when that came before the pause, so
 * mail that arrived between that poll and the pause is not skipped (duplicates are dropped by
 * Message-ID). A mailbox that never read (or is not paused) keeps its "read from": nothing to catch up on.
 */
export function readFromSincePaused(mailbox: { pausedAt: Date | null; lastSyncAt: Date | null; readFrom: Date | null }): Date | null {
  // Never read, or not paused: nothing to catch up on
  if (!mailbox.lastSyncAt || !mailbox.pausedAt) return mailbox.readFrom;
  return mailbox.lastSyncAt.getTime() <= mailbox.pausedAt.getTime() ? mailbox.lastSyncAt : mailbox.pausedAt;
}

/** IMAP SINCE compares dates without time or zone: a day earlier, so no server's zone hides a message. Null stays null. */
export const IMAP_SINCE_MARGIN_MS = 24 * 60 * 60 * 1000;

export function imapSearchSince(since: Date | null): Date | null {
  return since ? new Date(since.getTime() - IMAP_SINCE_MARGIN_MS) : null;
}
