/**
 * Text folded for searching with look-alike letters treated as one: "VINTED" finds "VlNTED" (an l
 * for the I) and "wallet" finds "WaIIetVault" (capital I's for the l's). Used by the system
 * administrators' searches of workspaces and people, where an impostor's name is spelt to fool the eye.
 *
 * Steps, in this order:
 * 1. NFKD and accents out: "Atención" → "Atencion", full-width and styled letters (Ｖ, 𝐕) → V.
 * 2. Each character through CONFUSABLES below, first as it is, then in lower case; whatever is not
 *    listed is just lower-cased. Upper and lower case can differ: Greek Ν (capital nu) looks like N,
 *    ν (small nu) like v.
 * 3. The letter pairs in CONFUSABLE_PAIRS ("rn" → "m", "vv" → "w").
 * 4. Runs of blanks become one space, and the ends are trimmed.
 *
 * The same function folds the stored text (the `searchText` columns, kept by the repositories) and
 * the term searched, so both sides land on the same letters. The client keeps a copy of it
 * (client/src/modules/app/domain/search-text.ts, with the same tests): change both together. Changing the lists changes
 * what is stored, so it also needs a migration that fills the `searchText` columns again (see
 * AddConfusableSearchText).
 *
 * The folding loses information on purpose: it only decides what a search finds, never what is shown.
 */

/**
 * Characters that look like a Latin letter, and that letter (lower case).
 *
 * Decisions:
 * - I, i, l, 1, |, ı and their look-alikes all fold to "l": a capital I and a small l are the same
 *   stroke in most fonts, and people type their search in lower case, so a small i joins them too
 *   ("vinted" finds "VlNTED"). The cost: "lisa" also finds "iisa".
 * - O and 0 fold to "o".
 * - Cyrillic И (capital i) folds to "n": it reads as a mirrored N. Its small и is left alone.
 * - Cyrillic Н/н (en) fold to "h", В/в (ve) to "b", Greek Η (capital eta) to "h" and η (small) to "n".
 * - Digits other than 0 and 1 (5 for S, 8 for B…) are left alone: too many real names carry them.
 */
export const CONFUSABLES: Readonly<Record<string, string>> = {
  // The vertical stroke: I, l, 1, |, dotless ı, Cyrillic і/І and palochka ӏ/Ӏ, Greek Ι/ι, ǀ
  'I': 'l', 'i': 'l', 'l': 'l', '1': 'l', '|': 'l', 'ı': 'l', 'ǀ': 'l',
  'і': 'l', 'І': 'l', 'ӏ': 'l', 'Ӏ': 'l', 'Ι': 'l', 'ι': 'l',
  // The ring: zero, Cyrillic о/О, Greek ο/Ο
  '0': 'o', 'о': 'o', 'О': 'o', 'ο': 'o', 'Ο': 'o',
  // Cyrillic small letters
  'а': 'a', 'е': 'e', 'р': 'p', 'с': 'c', 'х': 'x', 'у': 'y', 'ѕ': 's', 'ј': 'j', 'һ': 'h', 'ԁ': 'd', 'ԛ': 'q', 'ԝ': 'w',
  // Cyrillic capitals (whose small forms are listed above or below)
  'А': 'a', 'В': 'b', 'Е': 'e', 'К': 'k', 'М': 'm', 'Н': 'h', 'Р': 'p', 'С': 'c', 'Т': 't', 'Х': 'x', 'У': 'y',
  'Ѕ': 's', 'Ј': 'j', 'И': 'n',
  // Cyrillic small letters shaped like small capitals
  'в': 'b', 'к': 'k', 'м': 'm', 'н': 'h', 'т': 't',
  // Greek capitals
  'Α': 'a', 'Β': 'b', 'Ε': 'e', 'Ζ': 'z', 'Η': 'h', 'Κ': 'k', 'Μ': 'm', 'Ν': 'n', 'Ρ': 'p', 'Τ': 't', 'Υ': 'y', 'Χ': 'x',
  // Greek small letters that look like a Latin one
  'α': 'a', 'κ': 'k', 'ν': 'v', 'ρ': 'p', 'τ': 't', 'υ': 'u', 'χ': 'x', 'η': 'n',
};

/** Pairs of letters that together look like one, after CONFUSABLES; replaced left to right. */
export const CONFUSABLE_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['rn', 'm'],
  ['vv', 'w'],
];

/** The text folded for searching (see the top of this file). */
export function searchText(text: string): string {
  let folded = '';
  for (const char of text.normalize('NFKD').replace(/\p{M}/gu, '')) {
    folded += CONFUSABLES[char] ?? CONFUSABLES[char.toLowerCase()] ?? char.toLowerCase();
  }
  for (const [pair, letter] of CONFUSABLE_PAIRS) folded = folded.split(pair).join(letter);
  return folded.replace(/\s+/g, ' ').trim();
}

/**
 * Several texts folded into one stored value, one per line: a search never contains a line break
 * (blanks fold to one space), so it cannot match across two of them.
 */
export function searchTextOf(...texts: (string | null | undefined)[]): string {
  return texts.map((t) => searchText(t ?? '')).filter(Boolean).join('\n');
}

/** A person's stored search text: their full name on one line, their email on the next. */
export function userSearchText(firstName: string, lastName: string, email: string): string {
  return searchTextOf(`${firstName} ${lastName}`, email);
}
