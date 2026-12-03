import { decodeEntities, escapeHtml, sanitizeHtml } from '../../shared/domain/sanitize-html';
import { singleLineText } from '../../shared/domain/sanitize-plain-text';
import { EmailTemplateField, EmailTemplateKind, EmailTemplateTexts, FIELD_LIMITS, SINGLE_LINE_FIELDS, fieldsOf } from './email-template-kind';
import { EmailTemplateValues, VARIABLE_TOKEN, isVariable, variableAvailable, variablesIn } from './email-template-variables';

/** What a text may hold: paragraphs, line breaks, bold, italic, links, lists and a small heading. */
const TEXT_TAGS = ['h3'];

/** Where a link may point: the web and email. A variable ({{ticket_link}}) is filled in when sent. */
const LINK_SCHEMES = ['http:', 'https:', 'mailto:'];

export type EmailTemplateProblemCode = 'unknown-variable' | 'unavailable-variable' | 'too-long' | 'bad-link';

export interface EmailTemplateProblem {
  field: EmailTemplateField;
  code: EmailTemplateProblemCode;
  /** The variable or the link at fault; the limit for too-long. */
  detail: string;
}

/**
 * The texts as stored: only the fields this email has, single lines flattened, formatted texts
 * reduced to the allowed tags (what is pasted from Word or Gmail loses its styles), empty → null.
 */
export function cleanTexts(kind: EmailTemplateKind, texts: EmailTemplateTexts): EmailTemplateTexts {
  const clean: EmailTemplateTexts = {};
  for (const field of fieldsOf(kind)) {
    const raw = texts[field];
    if (raw === undefined) continue;
    const value = raw === null ? '' : SINGLE_LINE_FIELDS.includes(field) ? singleLineText(raw) : sanitizeHtml(raw, { extraTags: TEXT_TAGS }).trim();
    clean[field] = isBlank(value) ? null : value;
  }
  return clean;
}

/** Whether a formatted text says nothing ("<p></p>", "<p><br></p>", spaces). */
function isBlank(value: string): boolean {
  return decodeEntities(value.replace(/<[^>]*>/g, '')).trim() === '';
}

/** What keeps a template from being saved or tried: unknown variables, too long, links that are not allowed. */
export function problemsIn(kind: EmailTemplateKind, texts: EmailTemplateTexts): EmailTemplateProblem[] {
  const problems: EmailTemplateProblem[] = [];
  for (const field of fieldsOf(kind)) {
    const value = texts[field];
    if (!value) continue;
    for (const name of new Set(variablesIn(value))) {
      if (!isVariable(name)) problems.push({ field, code: 'unknown-variable', detail: name });
      else if (!variableAvailable(name, kind)) problems.push({ field, code: 'unavailable-variable', detail: name });
    }
    if (visibleLength(value, field) > FIELD_LIMITS[field]) problems.push({ field, code: 'too-long', detail: String(FIELD_LIMITS[field]) });
    if (!SINGLE_LINE_FIELDS.includes(field)) {
      for (const href of linksIn(value)) if (!linkAllowed(href)) problems.push({ field, code: 'bad-link', detail: href });
    }
  }
  return problems;
}

/** The length a person counts: the text without its tags. */
function visibleLength(value: string, field: EmailTemplateField): number {
  return SINGLE_LINE_FIELDS.includes(field) ? value.length : decodeEntities(value.replace(/<[^>]*>/g, '')).length;
}

function linksIn(html: string): string[] {
  return [...html.matchAll(/<a\b[^>]*\bhref="([^"]*)"/gi)].map((m) => decodeEntities(m[1]).trim());
}

function linkAllowed(href: string): boolean {
  if (/^\{\{\s*[^{}]*\s*\}\}$/.test(href)) return true;
  const scheme = /^([a-z][a-z0-9+.-]*:)/i.exec(href)?.[1].toLowerCase();
  return !!scheme && LINK_SCHEMES.includes(scheme);
}

/** Marks where an empty value was, so the spacing and punctuation around it can be mended. */
const EMPTY = '\u0000';

/**
 * Fills the variables in. In a formatted text each value is escaped; a subject or a headline gets
 * them as they are (the caller escapes the headline). An empty value takes the space and the comma
 * in front of it along when punctuation follows ("Hi {{customer_name}}," → "Hi,", "Hola, {{customer_name}}:"
 * → "Hola:"), so a customer without a name never reads "Hi ,".
 */
export function fillVariables(text: string, values: EmailTemplateValues, mode: 'plain' | 'html'): string {
  let filled = text.replace(VARIABLE_TOKEN, (_match, name: string) => {
    const value = isVariable(name) ? values[name] : null;
    if (value === null || value === undefined || value.trim() === '') return EMPTY;
    return mode === 'html' ? escapeHtml(value) : value;
  });
  if (!filled.includes(EMPTY)) return filled;
  filled = filled.replace(new RegExp(`[ \\t]*,?[ \\t]*${EMPTY}(?=[ \\t]*[,.;:!?)])`, 'g'), '');
  filled = filled.replace(new RegExp(`[ \\t]*${EMPTY}[ \\t]*`, 'g'), ' ');
  filled = filled.replace(/ {2,}/g, ' ').replace(/(>|^) /g, '$1').replace(/ (<|$)/g, '$1');
  return filled;
}

/** A filled formatted text, checked again: the values are escaped, so only the stored tags remain. */
export function renderFormatted(text: string, values: EmailTemplateValues): string {
  return sanitizeHtml(fillVariables(text, values, 'html'), { extraTags: TEXT_TAGS });
}

/** A filled single line (subject, headline), plain. */
export function renderLine(text: string, values: EmailTemplateValues): string {
  return singleLineText(fillVariables(text, values, 'plain'));
}
