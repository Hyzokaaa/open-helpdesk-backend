import { DomainValidationError } from '../../shared/domain/errors';
import { isWildcard } from '../../shared/domain/mail-address';

export { cleanAlias, isWildcard } from '../../shared/domain/mail-address';

/**
 * The addresses a mailbox takes email for, and which mailbox gets an email when two of them read
 * the same inbox. An alias is an exact address or a wildcard: one "*" before the "@" standing for
 * any text (also none), with the domain always written, such as "helpdesk-*@example.com" or
 * "*@example.com" for the whole domain. Never in the domain: it would take mail for domains that are not yours.
 */
export interface AddressOwner {
  address: string;
  addressMode: string;
  acceptedAddresses: string[];
}

/** Where a mailbox reads its mail: two mailboxes on the same one see the same emails. */
export interface InboxOf {
  imapHost?: string | null;
  imapUser?: string | null;
  imapFolder?: string | null;
}

/** An exact address wins over any wildcard. */
const EXACT = Number.MAX_SAFE_INTEGER;

/** Whether a specificity (aliasSpecificity, mailboxSpecificity) is an exact address and not a wildcard. */
export function isExactSpecificity(specificity: number | null): boolean {
  return specificity === EXACT;
}

/** How closely an alias matches an address: exact beats any wildcard, a longer wildcard a shorter one; null when it does not. */
export function aliasSpecificity(alias: string, address: string): number | null {
  const a = alias.trim().toLowerCase();
  const r = address.trim().toLowerCase();
  if (!isWildcard(a)) return a === r ? EXACT : null;
  const [before, after] = a.split('*');
  const matches = r.length >= before.length + after.length && r.startsWith(before) && r.endsWith(after);
  return matches ? before.length + after.length : null;
}

/** The addresses it takes: its own, plus its aliases when it takes them. */
function ownAddresses(mailbox: AddressOwner): string[] {
  return [mailbox.address, ...(mailbox.addressMode === 'aliases' ? mailbox.acceptedAddresses : [])];
}

/** How closely the mailbox matches a recipient, by its best address; null when none does. */
export function mailboxSpecificity(mailbox: AddressOwner, recipient: string): number | null {
  let best: number | null = null;
  for (const own of ownAddresses(mailbox)) {
    const s = aliasSpecificity(own, recipient);
    if (s !== null && (best === null || s > best)) best = s;
  }
  return best;
}

/** IMAP names the inbox INBOX whatever its case; any other folder keeps its own. */
function folderKey(folder?: string | null): string {
  const name = folder?.trim() || 'INBOX';
  return name.toUpperCase() === 'INBOX' ? 'INBOX' : name;
}

/** Whether two mailboxes read the same inbox (server, user and folder), so they see the same emails. */
export function sameInbox(a: InboxOf, b: InboxOf): boolean {
  const norm = (v?: string | null) => (v ?? '').trim().toLowerCase();
  return !!norm(a.imapHost) && norm(a.imapHost) === norm(b.imapHost) && norm(a.imapUser) === norm(b.imapUser)
    && folderKey(a.imapFolder) === folderKey(b.imapFolder);
}

/**
 * The recipients the mailbox takes: those it matches, unless a mailbox reading the same inbox
 * (`rivals`) matches them more closely (a tie takes it in both). A rival on another inbox never
 * counts: it may never see this copy, and the email would be lost.
 */
export function recipientsTaken(mailbox: AddressOwner, recipients: string[], rivals: AddressOwner[] = []): string[] {
  return recipients.filter((r) => {
    const mine = mailboxSpecificity(mailbox, r);
    if (mine === null) return false;
    return !rivals.some((rival) => (mailboxSpecificity(rival, r) ?? -1) > mine);
  });
}

/** The address it was received on, for replies from it: the closest match among the recipients it takes. */
export function receivedAddress(mailbox: AddressOwner, recipients: string[], rivals: AddressOwner[] = []): string {
  let best: { address: string; score: number } | null = null;
  for (const r of recipientsTaken(mailbox, recipients, rivals)) {
    for (const own of ownAddresses(mailbox)) {
      const score = aliasSpecificity(own, r);
      // An exact one keeps its saved spelling; a wildcard gives the address the email was sent to
      if (score !== null && (!best || score > best.score)) best = { address: isWildcard(own) ? r.trim() : own, score };
    }
  }
  return best?.address ?? mailbox.address;
}

/**
 * The same wildcard on two mailboxes reading the same inbox could never say which one gets the
 * email: refused. On different inboxes each takes what reaches its own.
 */
type Owner = InboxOf & AddressOwner & { getId(): string };
export function ensureWildcardsNotShared(mailbox: Owner, others: Owner[]): void {
  if (mailbox.addressMode !== 'aliases') return;
  for (const alias of mailbox.acceptedAddresses.filter(isWildcard)) {
    const key = alias.trim().toLowerCase();
    const taken = others.find((o) => o.getId() !== mailbox.getId() && sameInbox(mailbox, o) && o.addressMode === 'aliases'
      && o.acceptedAddresses.some((a) => a.trim().toLowerCase() === key));
    if (taken) throw new DomainValidationError(`The wildcard "${alias}" is already used by ${taken.address}, which reads the same inbox`);
  }
}

/** The other active mailboxes of its workspace that read the same inbox: the ones an email can go to instead. */
export function inboxRivals<T extends InboxOf & { getId(): string; isActive: boolean; workspaceId: string | null }>(mailbox: T, all: T[]): T[] {
  return all.filter((o) => o.getId() !== mailbox.getId() && o.isActive && o.workspaceId === mailbox.workspaceId && sameInbox(o, mailbox));
}
