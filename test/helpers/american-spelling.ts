/** American spellings outside {placeholders} and HTML tags; each needs its British text. */
const AMERICAN = /\b(organiz\w*|colors?|colored|canceled|canceling|centers?|(un)?authoriz\w*|\w+iz(e|ed|es|ing|ation)|behaviors?|favorites?|license|analyze|catalog|gray)\b/gi;
const BRITISH_SAME = new Set(['size', 'sizes', 'resize', 'resized', 'seize', 'prize', 'capsize']);

/** The first American spelling in the text, if any. */
export const americanWord = (text: string): string | undefined =>
  (text.replace(/\{[^}]*\}/g, ' ').replace(/<[^>]*>/g, ' ').match(AMERICAN) ?? []).find((w) => !BRITISH_SAME.has(w.toLowerCase()));
