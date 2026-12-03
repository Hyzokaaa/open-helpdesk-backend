import { t } from './i18n';
import { escapeAttr, escapeHtml } from '../../shared/domain/sanitize-html';

/*
 * The frame and the building blocks every email is made of. Mail clients are the constraint:
 * tables with role="presentation" for layout, inline styles, the system font stack, buttons as a
 * coloured cell around a link, and border-radius only as an enhancement (Outlook draws squares).
 * The <style> tag only adds the mobile and dark-mode refinements; without it the email still
 * reads well. Every colour used for text reaches 4.5:1 on its background.
 */

/** Design tokens. #9CA3AF and #059669 are never used for text: they fail contrast. */
export const EMAIL_COLORS = {
  page: '#F3F4F6',
  card: '#FFFFFF',
  panel: '#F8FAFC',
  border: '#E5E7EB',
  textStrong: '#111827',
  text: '#374151',
  textMuted: '#4B5563',
  textSubtle: '#6B7280',
  primary: '#047857',
  link: '#047857',
} as const;

export type EmailTone = 'success' | 'neutral' | 'warning' | 'danger';

/** Text and background of each tone (pills, notices, rating links). */
const TONES: Record<EmailTone, { text: string; background: string; border: string }> = {
  success: { text: '#065F46', background: '#D1FAE5', border: '#065F46' },
  neutral: { text: '#374151', background: '#E5E7EB', border: '#374151' },
  warning: { text: '#92400E', background: '#FFFBEB', border: '#B45309' },
  danger: { text: '#B91C1C', background: '#FEF2F2', border: '#B91C1C' },
};

export const EMAIL_FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

const APP_NAME = () => t('email.header', 'en');

/** Font declarations for a text cell: size / line height, colour, weight. */
function font(size: number, lineHeight: number, color: string, weight: 'normal' | 'bold' = 'normal'): string {
  return `font-family: ${EMAIL_FONT}; font-size: ${size}px; line-height: ${lineHeight}px; color: ${color}; font-weight: ${weight};`;
}

const TABLE = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';

/** Who the email comes from, at its head: the workspace for its emails, else the installation. */
export interface EmailBrand {
  name: string;
  /**
   * A public PNG of the workspace's logo, 32px high, drawn on a fixed white cell so a dark logo
   * survives dark mode. Not wired yet: there is no stable public URL for logos.
   */
  logoUrl?: string | null;
}

interface LayoutOptions {
  /**
   * The email can be answered: it opens with the line replies are cut at, so what the customer
   * writes is told apart from the quote of this email in any mail client and language.
   */
  replyMarker?: boolean;
  /** Emails sent in a workspace's name carry it at the head; without it, the installation's name. */
  brand?: EmailBrand | null;
  /** Lines under the divider at the end of the card, already HTML (escape values before). */
  footer?: string[];
}

const STYLE = `
<style>
  @media only screen and (max-width: 620px) {
    .oh-pad { padding-left: 20px !important; padding-right: 20px !important; }
    .oh-outer { padding-left: 0 !important; padding-right: 0 !important; }
    .oh-btn { width: 100% !important; }
    .oh-btn a { display: block !important; text-align: center !important; }
    .oh-stack { display: block !important; width: 100% !important; box-sizing: border-box; padding: 0 0 8px !important; }
  }
  .oh-message a { color: ${EMAIL_COLORS.link}; text-decoration: underline; }
  @media (prefers-color-scheme: dark) {
    .oh-page { background-color: #111827 !important; }
    .oh-card { background-color: #1F2937 !important; border-color: #374151 !important; }
    .oh-panel { background-color: #111827 !important; border-color: #374151 !important; }
    .oh-strong { color: #F9FAFB !important; }
    .oh-text { color: #E5E7EB !important; }
    .oh-subtle { color: #D1D5DB !important; }
    .oh-brand, .oh-link, .oh-message a { color: #6EE7B7 !important; }
    .oh-divider { border-color: #374151 !important; }
  }
</style>`;

function headerHtml(brand: EmailBrand | null | undefined): string {
  if (!brand) {
    return `<td class="oh-brand" style="${font(18, 24, EMAIL_COLORS.primary, 'bold')}">${escapeHtml(APP_NAME())}</td>`;
  }
  const name = escapeHtml(brand.name);
  const logo = brand.logoUrl
    ? `<td style="padding: 0 12px 0 0; vertical-align: middle;"><table ${TABLE}><tr><td bgcolor="#FFFFFF" style="background-color: #FFFFFF; padding: 4px; border-radius: 6px;"><img src="${escapeAttr(brand.logoUrl)}" height="32" alt="${escapeAttr(brand.name)}" style="display: block; height: 32px; width: auto; border: 0; ${font(14, 20, EMAIL_COLORS.textStrong, 'bold')}"></td></tr></table></td>`
    : '';
  return `${logo}<td class="oh-strong" style="vertical-align: middle; ${font(18, 24, EMAIL_COLORS.textStrong, 'bold')}">${name}</td>`;
}

/**
 * The whole email: the reply line (when it can be answered), then the card with the sender's
 * name, the content blocks (24px apart) and the footer.
 */
export function emailLayout(lang: string, content: string | string[], options: LayoutOptions = {}): string {
  const blocks = (Array.isArray(content) ? content : [content]).map((b) => b.trim()).filter((b) => b !== '');
  const body = blocks
    .map((block, i) => `<tr><td class="oh-pad" style="padding: 0 32px ${i === blocks.length - 1 ? 32 : 24}px;">${block}</td></tr>`)
    .join('\n');
  // The first visible line, outside the card, so a client quoting the email quotes it first
  const marker = options.replyMarker
    ? `<tr><td class="oh-subtle" align="center" style="padding: 0 16px 16px; text-align: center; ${font(12, 18, EMAIL_COLORS.textSubtle)}">${t('email.replyMarker', lang)}</td></tr>`
    : '';
  const footerLines = (options.footer ?? []).filter((l) => l.trim() !== '');
  const footer = footerLines.length === 0 ? '' : `
<tr><td class="oh-pad" style="padding: 0 32px;"><table ${TABLE} width="100%"><tr><td class="oh-divider" style="border-top: 1px solid ${EMAIL_COLORS.border}; font-size: 1px; line-height: 1px;">&nbsp;</td></tr></table></td></tr>
<tr><td class="oh-pad" style="padding: 16px 32px 32px;">${footerLines.map((line, i) => `<p class="oh-subtle" style="margin: ${i === 0 ? 0 : 8}px 0 0; ${font(13, 18, EMAIL_COLORS.textSubtle)}">${line}</p>`).join('')}</td></tr>`;

  return `
<!DOCTYPE html>
<html lang="${escapeAttr(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
${STYLE}
</head>
<body class="oh-page" style="margin: 0; padding: 0; background-color: ${EMAIL_COLORS.page}; -webkit-text-size-adjust: 100%;">
<table ${TABLE} width="100%" class="oh-page" bgcolor="${EMAIL_COLORS.page}" style="background-color: ${EMAIL_COLORS.page};">
<tr><td class="oh-outer" align="center" style="padding: 24px 16px;">
<!--[if mso]><table role="presentation" width="600" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table ${TABLE} width="100%" style="max-width: 600px; margin: 0 auto;">
${marker}
<tr><td>
<table ${TABLE} width="100%" class="oh-card" bgcolor="${EMAIL_COLORS.card}" style="background-color: ${EMAIL_COLORS.card}; border: 1px solid ${EMAIL_COLORS.border}; border-radius: 12px; border-collapse: separate;">
<tr><td class="oh-pad" style="padding: 32px 32px 24px;"><table ${TABLE}><tr>${headerHtml(options.brand)}</tr></table></td></tr>
${body}
${footer}
</table>
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`.trim();
}

/** The workspace at the head of its emails; a missing name falls back to the installation. */
export function workspaceBrand(name: string | null | undefined): EmailBrand | null {
  return name ? { name } : null;
}

// ── Content blocks: each returns one block for emailLayout ──

/** The headline (24px) and, under it, its intro sentence. Both are HTML (escape values before). */
export function headlineHtml(title: string, intro?: string): string {
  const introHtml = intro
    ? `<p class="oh-text" style="margin: 8px 0 0; ${font(16, 24, EMAIL_COLORS.text)}">${intro}</p>`
    : '';
  return `<h1 class="oh-strong" style="margin: 0; ${font(24, 32, EMAIL_COLORS.textStrong, 'bold')}">${title}</h1>${introHtml}`;
}

/**
 * A text a workspace wrote (paragraphs, a small heading, lists, links, bold, italic), already
 * reduced to those tags: each gets the styles of the rest of the email inline, since mail clients
 * drop most of a <style> tag.
 */
export function formattedTextHtml(html: string): string {
  if (!html.trim()) return '';
  // Each block is spaced from the one above it; the first sits on the layout's own spacing
  const styled = html
    .replace(/<p>/g, `<p class="oh-text" style="margin: 16px 0 0; ${font(16, 24, EMAIL_COLORS.text)}">`)
    .replace(/<h3>/g, `<h3 class="oh-strong" style="margin: 16px 0 0; ${font(16, 24, EMAIL_COLORS.textStrong, 'bold')}">`)
    .replace(/<(ul|ol)>/g, `<$1 class="oh-text" style="margin: 16px 0 0; padding-left: 24px; ${font(16, 24, EMAIL_COLORS.text)}">`)
    .replace(/<li>/g, '<li style="margin: 0 0 4px;">')
    .replace(/<a /g, `<a style="color: ${EMAIL_COLORS.link}; text-decoration: underline;" `)
    .replace('margin: 16px 0 0;', 'margin: 0;');
  return `<div class="oh-message">${styled}</div>`;
}

/** The subject of a workspace's wording, with the ticket's reference at its end so a reply finds the ticket. */
export function customSubject(subject: string, ticketNumber: string | null | undefined): string {
  return ticketNumber && !subject.includes(ticketNumber) ? `${subject} — ${ticketNumber}` : subject;
}

/** A subheading (16px bold) over the block that follows it in the same block. HTML. */
export function subheadingHtml(text: string): string {
  return `<p class="oh-strong" style="margin: 0 0 16px; ${font(16, 24, EMAIL_COLORS.textStrong, 'bold')}">${text}</p>`;
}

/** Body paragraphs (16px), 16px apart. HTML. */
export function paragraphsHtml(...paragraphs: string[]): string {
  return paragraphs
    .filter((p) => p)
    .map((p, i) => `<p class="oh-text" style="margin: ${i === 0 ? 0 : 16}px 0 0; ${font(16, 24, EMAIL_COLORS.text)}">${p}</p>`)
    .join('');
}

/** Secondary lines (14px), such as how long a link lasts. HTML. */
export function secondaryHtml(...lines: string[]): string {
  return lines
    .filter((l) => l)
    .map((l, i) => `<p class="oh-text" style="margin: ${i === 0 ? 0 : 8}px 0 0; ${font(14, 20, EMAIL_COLORS.textMuted)}">${l}</p>`)
    .join('');
}

/** A bold value, for names and titles inside a sentence (never coloured: colour means link). */
export function strongHtml(value: string): string {
  return `<strong class="oh-strong" style="color: ${EMAIL_COLORS.textStrong}; font-weight: bold;">${escapeHtml(value)}</strong>`;
}

/** A link inside text: primary green and underlined. `url` is raw; `label` is HTML. */
export function inlineLinkHtml(url: string, label: string): string {
  return `<a class="oh-link" href="${escapeAttr(url)}" style="color: ${EMAIL_COLORS.link}; text-decoration: underline;">${label}</a>`;
}

export interface DataRow {
  /** HTML. */
  label: string;
  /** HTML (escape values before). */
  value: string;
  strong?: boolean;
}

/** The grey panel of label / value rows. The ticket's reference goes first. */
export function dataTableHtml(rows: DataRow[]): string {
  const shown = rows.filter((r) => r.value !== '');
  if (shown.length === 0) return '';
  const trs = shown.map((r) => `<tr>
<td class="oh-subtle" width="35%" style="width: 35%; padding: 6px 12px 6px 0; vertical-align: top; ${font(14, 22, EMAIL_COLORS.textSubtle)}">${r.label}</td>
<td class="oh-strong" style="padding: 6px 0; vertical-align: top; word-break: break-word; ${font(15, 22, EMAIL_COLORS.textStrong, r.strong ? 'bold' : 'normal')}">${r.value}</td>
</tr>`).join('');
  return `<table ${TABLE} width="100%" class="oh-panel" bgcolor="${EMAIL_COLORS.panel}" style="background-color: ${EMAIL_COLORS.panel}; border: 1px solid ${EMAIL_COLORS.border}; border-radius: 8px; border-collapse: separate;">
<tr><td style="padding: 14px 20px;"><table ${TABLE} width="100%">${trs}</table></td></tr>
</table>`;
}

/** The reference row and the title row of a ticket, for dataTableHtml. */
export function ticketRows(lang: string, ticketNumber: string | null | undefined, ticketName: string, titleLabel = t('ticketCreated.fieldTitle', lang)): DataRow[] {
  return [
    { label: t('email.fieldReference', lang), value: ticketNumber ? escapeHtml(ticketNumber) : '', strong: true },
    { label: titleLabel, value: escapeHtml(ticketName), strong: true },
  ];
}

/** A status as a pill: text on its tone, so it never depends on the colour alone. `text` is HTML. */
export function pillHtml(text: string, tone: EmailTone): string {
  const c = TONES[tone];
  // The notice tints are too pale for a small pill: amber and red pills take the next shade (still over 5:1)
  const background = { warning: '#FEF3C7', danger: '#FEE2E2' }[tone as string] ?? c.background;
  return `<span style="display: inline-block; padding: 2px 10px; border-radius: 999px; background-color: ${background}; color: ${c.text}; font-family: ${EMAIL_FONT}; font-size: 14px; line-height: 20px; font-weight: bold; white-space: nowrap;">${text}</span>`;
}

/** A change of status: before → after, each a pill. HTML. */
export function statusChangeHtml(before: string, after: string): string {
  return `${pillHtml(before, 'neutral')} <span class="oh-subtle" style="color: ${EMAIL_COLORS.textSubtle}; padding: 0 4px;">&rarr;</span> ${pillHtml(after, 'success')}`;
}

/**
 * A notice to stand out: tinted cell with a 3px left border and, when given, a bold label first.
 * Both are HTML.
 */
export function noticeHtml(body: string, options: { label?: string; tone?: EmailTone } = {}): string {
  const c = TONES[options.tone ?? 'warning'];
  const label = options.label
    ? `<p style="margin: 0 0 4px; ${font(15, 22, c.text, 'bold')}">${options.label}</p>`
    : '';
  return `<table ${TABLE} width="100%"><tr><td bgcolor="${c.background}" style="background-color: ${c.background}; border-left: 3px solid ${c.border}; padding: 12px 16px; border-radius: 0 8px 8px 0;">${label}<div style="${font(15, 22, c.text)}">${body}</div></td></tr></table>`;
}

/** A message as it was written: the author in bold, then the text with a green bar. Both HTML. */
export function messageHtml(author: string, body: string, files: { name: string; size: string }[] = [], filesLabel = ''): string {
  const filesHtml = files.length === 0 ? '' : `
<p class="oh-subtle" style="margin: 16px 0 4px; ${font(13, 18, EMAIL_COLORS.textSubtle)}">${filesLabel}</p>
${files.map((f) => `<p class="oh-text" style="margin: 0; ${font(14, 20, EMAIL_COLORS.text)}">${escapeHtml(f.name)} <span class="oh-subtle" style="color: ${EMAIL_COLORS.textSubtle};">(${escapeHtml(f.size)})</span></p>`).join('')}`;
  return `<p class="oh-strong" style="margin: 0 0 8px; ${font(16, 24, EMAIL_COLORS.textStrong, 'bold')}">${author}</p>
<table ${TABLE} width="100%" class="oh-panel" bgcolor="${EMAIL_COLORS.panel}" style="background-color: ${EMAIL_COLORS.panel};"><tr><td class="oh-text oh-message" style="border-left: 3px solid ${EMAIL_COLORS.primary}; padding: 12px 16px; word-break: break-word; ${font(16, 24, EMAIL_COLORS.text)}">${body}</td></tr></table>${filesHtml}`;
}

/** The email's one button. `url` is raw; `label` is HTML. */
export function actionButtonHtml(url: string, label: string): string {
  return `<table ${TABLE} class="oh-btn"><tr><td bgcolor="${EMAIL_COLORS.primary}" align="center" style="background-color: ${EMAIL_COLORS.primary}; border-radius: 8px; mso-padding-alt: 14px 28px;"><a href="${escapeAttr(url)}" style="display: inline-block; padding: 14px 28px; border-radius: 8px; text-decoration: none; ${font(16, 20, '#FFFFFF', 'bold')}">${label}</a></td></tr></table>`;
}

/** The "View ticket" button. `url` is the raw URL; it is escaped here for the attribute. */
export function buttonHtml(lang: string, url: string): string {
  return actionButtonHtml(url, t('email.viewTicket', lang));
}

/**
 * The way to the ticket: its button, or, when there is no link the reader can open, the reminder
 * that replying to the email reaches the ticket (nothing when a reply would not either).
 */
export function ticketActionHtml(lang: string, url: string | null, canReply: boolean): string {
  if (url) return buttonHtml(lang, url);
  if (!canReply) return '';
  return paragraphsHtml(t('email.replyToAddInfo', lang));
}

export interface RatingLink {
  url: string;
  /** A face character, so the choice never rests on colour alone. */
  face: string;
  /** HTML. */
  label: string;
  tone: EmailTone;
}

/** The satisfaction rating: outlined link cells in a row, stacked on narrow screens. */
export function ratingLinksHtml(links: RatingLink[]): string {
  const width = Math.floor(100 / links.length);
  const cells = links.map((l, i) => {
    const c = l.tone === 'neutral' ? { text: TONES.neutral.text, background: '#F3F4F6', border: TONES.neutral.border } : TONES[l.tone];
    const background = l.tone === 'success' ? '#ECFDF5' : c.background;
    return `<td class="oh-stack" width="${width}%" style="width: ${width}%; padding: 0 ${i === links.length - 1 ? 0 : 8}px 0 0; vertical-align: top;">
<table ${TABLE} width="100%"><tr><td bgcolor="${background}" align="center" style="background-color: ${background}; border: 1px solid ${c.border}; border-radius: 8px;"><a href="${escapeAttr(l.url)}" style="display: block; padding: 12px 8px; text-align: center; text-decoration: none; ${font(15, 20, c.text, 'bold')}">${l.face}&nbsp;${l.label}</a></td></tr></table>
</td>`;
  }).join('');
  return `<table ${TABLE} width="100%"><tr>${cells}</tr></table>`;
}

// ── Footer lines ──

/** The ticket's reference and why the reader gets the email, for ticket emails. HTML. */
export function ticketFooter(lang: string, ticketNumber: string | null | undefined, why: string): string[] {
  return [ticketNumber ? escapeHtml(ticketNumber) : '', why];
}
