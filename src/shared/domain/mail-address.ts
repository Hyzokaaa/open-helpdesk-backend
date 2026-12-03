import { DomainValidationError } from './errors';

/**
 * The shape of an address mail can be delivered to: something before one "@", a domain with a dot
 * after it, and no spaces. Deliberately loose (no RFC 5322 parser): it only has to keep out what
 * can never receive an email, such as "@", "a@" or "bad@x y", which otherwise get saved and match nothing.
 */
const ADDRESS_SHAPE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

export function isMailAddress(value: string): boolean {
  return ADDRESS_SHAPE.test(value);
}

/** The address trimmed, or a DomainValidationError naming what it is for. */
export function cleanMailAddress(value: string, what = 'The address'): string {
  const address = (value ?? '').trim();
  if (!isMailAddress(address)) throw new DomainValidationError(`${what} "${address}" is not a valid email address`);
  return address;
}

/**
 * An alias is an exact address or a wildcard: one "*" before the "@" for any text, the domain always
 * written ("helpdesk-*@example.com", "*@example.com"). See mailbox-address-match for how it matches.
 */
export function isWildcard(alias: string): boolean {
  return alias.includes('*');
}

/** The alias trimmed and checked: a valid address, or a wildcard with one "*" before the "@". */
export function cleanAlias(value: string, what = 'The alias'): string {
  const alias = (value ?? '').trim();
  if (!isWildcard(alias)) {
    if (!isMailAddress(alias)) throw new DomainValidationError(`${what} "${alias}" is not a valid email address`);
    return alias;
  }
  const at = alias.lastIndexOf('@');
  const stars = alias.split('*').length - 1;
  // One "*", in the part before the "@": the rest must read as an address once it stands for some text
  if (stars !== 1 || alias.indexOf('*') > at || !isMailAddress(alias.replace('*', 'x'))) {
    throw new DomainValidationError(`${what} "${alias}" is not a valid address or wildcard: use one "*" before the "@", such as helpdesk-*@example.com`);
  }
  return alias;
}

/**
 * The aliases a mailbox also receives on: each one a valid address, trimmed, without repeats
 * (case aside, as mail servers treat them) and without the main address, which is always accepted anyway.
 */
export function cleanAliases(aliases: string[], mainAddress: string): string[] {
  const main = mainAddress.trim().toLowerCase();
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const raw of aliases) {
    const alias = cleanAlias(raw);
    const key = alias.toLowerCase();
    if (key === main || seen.has(key)) continue;
    seen.add(key);
    clean.push(alias);
  }
  return clean;
}

/**
 * A mail server port: a whole number from 1 to 65535. Checked here because a port out of range
 * reaches the mail library as a raw socket error, and one that is not a number makes it fall back
 * to its default port silently, so a test would say it reached a server it never tried.
 */
export function ensureMailPort(port: unknown, what = 'The port'): void {
  if (typeof port !== 'number' || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new DomainValidationError(`${what} must be a whole number from 1 to 65535`);
  }
}

/** How often a new mailbox is read, in seconds: every 5 minutes. */
export const DEFAULT_POLL_INTERVAL = 300;
export const MIN_POLL_INTERVAL = 30;
export const MAX_POLL_INTERVAL = 3600;

/** How often a mailbox is read: a whole number of seconds from 30 (half a minute) to 3600 (an hour). */
export function ensurePollInterval(seconds: unknown): void {
  if (typeof seconds !== 'number' || !Number.isInteger(seconds) || seconds < MIN_POLL_INTERVAL || seconds > MAX_POLL_INTERVAL) {
    throw new DomainValidationError(`How often it is read must be a whole number of seconds from ${MIN_POLL_INTERVAL} to ${MAX_POLL_INTERVAL}`);
  }
}
