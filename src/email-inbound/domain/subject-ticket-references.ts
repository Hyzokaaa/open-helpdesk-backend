/** Letters and digits joined by hyphens: a reference, maybe glued to other hyphenated words. */
const HYPHENATED_RUN = /[A-Za-z0-9]+(?:-[A-Za-z0-9]+)+/g;

/** Each candidate costs a lookup: a subject full of hyphenated ids does not cost more than this. */
const MAX_CANDIDATES = 20;

/** Prefix (1 to 10), dash, counter or code (3 to 12): TK-000042, ACME-7QX4M2K. */
const isPlain = ([prefix, code]: string[]) => prefix.length <= 10 && code.length >= 3 && code.length <= 12;
/** With an organization's reference (1 to 10) in between: TK-ACME-000042. */
const withOrganization = ([prefix, organization, code]: string[]) => organization.length <= 10 && isPlain([prefix, code]);

/**
 * The ways a subject may spell a ticket reference, upper case, most specific first. Every window
 * of two or three parts of each hyphenated run is a candidate, so a word glued in front
 * (Fwd-TK-000042, Wi-Fi-TK-000042) or behind (TK-000042-Printer) does not hide the reference.
 * Only candidates: whether one is a ticket of the workspace is for the caller to find out.
 */
export function subjectTicketReferences(subject: string): string[] {
  const candidates = new Set<string>();
  for (const [run] of subject.toUpperCase().matchAll(HYPHENATED_RUN)) {
    const parts = run.split('-');
    for (let i = 0; i + 3 <= parts.length; i++) {
      const span = parts.slice(i, i + 3);
      if (withOrganization(span)) candidates.add(span.join('-'));
    }
    for (let i = 0; i + 2 <= parts.length; i++) {
      const span = parts.slice(i, i + 2);
      if (isPlain(span)) candidates.add(span.join('-'));
    }
  }
  return [...candidates].slice(0, MAX_CANDIDATES);
}
