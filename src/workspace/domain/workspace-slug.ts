import { DomainValidationError } from '../../shared/domain/errors';

/** How often a workspace may change its address, except for a system administrator. */
export const SLUG_CHANGE_INTERVAL_DAYS = 30;

const MIN_LENGTH = 3;
const MAX_LENGTH = 50;
const SHAPE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Only the words that collide with the app's own routes where a slug goes: /dashboard/workspaces/new,
 * the API under /workspaces/<slug>, and /portal/kb and /portal/tickets/<token> beside /portal/<slug>. Kept in step with
 * the client's list (workspace-slug.ts there).
 */
const RESERVED = new Set(['new', 'check-slug', 'resolve-slug', 'deleted', 'import', 'kb', 'tickets']);

/** Whether a slug is one the app's own routes use. */
export function isReservedWorkspaceSlug(slug: string): boolean {
  return RESERVED.has(slug);
}

/** The address as typed, lowercased and trimmed; refused unless it is a valid workspace address. */
export function checkWorkspaceSlug(input: string): string {
  const slug = input.trim().toLowerCase();
  if (slug.length < MIN_LENGTH || slug.length > MAX_LENGTH) {
    throw new DomainValidationError(`The address must have ${MIN_LENGTH} to ${MAX_LENGTH} characters`);
  }
  if (!SHAPE.test(slug)) {
    throw new DomainValidationError('The address can only have lowercase letters, digits and single hyphens between them');
  }
  if (RESERVED.has(slug)) throw new DomainValidationError('This address is reserved');
  return slug;
}

/** When the address may change again, or null when it may now. */
export function nextSlugChangeAt(lastChange: Date | null, now: Date): Date | null {
  if (!lastChange) return null;
  const next = new Date(lastChange.getTime() + SLUG_CHANGE_INTERVAL_DAYS * 24 * 60 * 60 * 1000);
  return next > now ? next : null;
}
