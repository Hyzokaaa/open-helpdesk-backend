import { escapeAttr, escapeHtml } from '../../shared/domain/sanitize-html';
import { WorkspaceEmailSettings } from './entities/workspace-email-settings';
import { EmailTemplateTexts } from './email-template-kind';
import { baseLanguage } from './email-template-builtin';
import { EmailTemplateValues } from './email-template-variables';
import { renderFormatted, renderLine } from './email-template-text';

/**
 * A workspace's wording, filled in and ready for the email's frame. A part left out keeps the
 * app's text; the frame (ticket panel, button, survey question, the reference in the subject)
 * never changes.
 */
export interface CustomEmailText {
  /** Plain; the frame adds the ticket reference at its end. */
  subject?: string;
  /** Escaped. */
  headlineHtml?: string;
  bodyHtml?: string;
  /** The team's reply: around the agent's message. */
  beforeHtml?: string;
  afterHtml?: string;
}

export function renderCustomText(texts: EmailTemplateTexts, values: EmailTemplateValues): CustomEmailText {
  const custom: CustomEmailText = {};
  if (texts.subject) custom.subject = renderLine(texts.subject, values);
  if (texts.headline) custom.headlineHtml = escapeHtml(renderLine(texts.headline, values));
  if (texts.body) custom.bodyHtml = renderFormatted(texts.body, values);
  if (texts.before) custom.beforeHtml = renderFormatted(texts.before, values);
  if (texts.after) custom.afterHtml = renderFormatted(texts.after, values);
  return custom;
}

/**
 * The workspace's footer lines (HTML, escaped): phone, website and the hours in the reader's
 * language (or the only ones written). Empty when the workspace wrote none.
 */
export function footerLines(settings: WorkspaceEmailSettings | null, lang: string): string[] {
  if (!settings) return [];
  const contact = [
    settings.phone ? escapeHtml(settings.phone) : null,
    settings.website ? `<a href="${escapeAttr(settings.website)}" style="color: inherit;">${escapeHtml(settings.website.replace(/^https?:\/\//i, ''))}</a>` : null,
  ].filter((part): part is string => !!part);
  const hours = settings.hours[baseLanguage(lang)] ?? Object.values(settings.hours)[0] ?? null;
  return [
    ...(contact.length > 0 ? [contact.join(' · ')] : []),
    ...(hours ? [escapeHtml(hours)] : []),
  ];
}
