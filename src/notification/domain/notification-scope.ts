/** How many workspaces one custom domain can ask about at once. */
const MAX_WORKSPACES = 20;
const SLUG = /^[a-z0-9][a-z0-9-]{0,62}$/;

/**
 * The workspaces a custom domain asks its notifications for, from `?workspaces=acme,beta`. None
 * given is every workspace (the central domain); slugs that are not valid ones are dropped, and a
 * list left empty asks for none, so a bad value never widens what is shown.
 */
export function workspaceSlugsOf(value: string | string[] | null | undefined): string[] | null {
  if (value === undefined || value === null) return null;
  const parts = (Array.isArray(value) ? value.join(',') : value).split(',').map((s) => s.trim().toLowerCase());
  return [...new Set(parts.filter((s) => SLUG.test(s)))].slice(0, MAX_WORKSPACES);
}
