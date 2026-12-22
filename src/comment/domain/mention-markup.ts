/**
 * How mentions are stored in a comment: `@[Display Name](id)`, the id a user id or `team:<id>`.
 * A `]` or `\` in the name is escaped with a backslash (`@[Level 2 [EU\]](team:…)`), so a name
 * may carry them; comments written before had no escapes and read the same.
 *
 * Every reader of the markup goes through here, so they never part ways.
 */
const MENTION_MARKUP = /@\[((?:\\.|[^\]\\])+)\]\(([^)]+)\)/g;

/** The name as written in the markup, with `]` and `\` escaped. */
export function escapeMentionName(name: string): string {
  return name.replace(/[\\\]]/g, '\\$&');
}

/** The markup of one mention. */
export function mentionMarkup(name: string, id: string): string {
  return `@[${escapeMentionName(name)}](${id})`;
}

/** Each mention replaced by what `replace` makes of its (unescaped) name and id. */
export function replaceMentions(content: string, replace: (name: string, id: string) => string): string {
  return content.replace(MENTION_MARKUP, (_markup, name: string, id: string) => replace(name.replace(/\\(.)/g, '$1'), id));
}

/** The ids mentioned, in order, repeats included. */
export function mentionedIds(content: string): string[] {
  return [...content.matchAll(MENTION_MARKUP)].map((match) => match[2]);
}
