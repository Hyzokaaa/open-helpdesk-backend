/**
 * Text to find anywhere in a column, for `ILIKE … ESCAPE '\'`: the `%`, `_` and `\` typed match
 * themselves instead of acting as wildcards (a search for "50%" finds "50%", not everything).
 */
export function containsPattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, '\\$&')}%`;
}

/** Text a column must start with, escaped the same way. */
export function startsWithPattern(text: string): string {
  return `${text.replace(/[\\%_]/g, '\\$&')}%`;
}

/** The clause that goes after every `LIKE`/`ILIKE` using a pattern from these functions. */
export const LIKE_ESCAPE = "ESCAPE '\\'";
