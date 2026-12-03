import { t } from '../../../email/templates/i18n';
import { escapeAttr, escapeHtml } from '../../../shared/domain/sanitize-html';
import { CsatRating } from '../../domain/enums/csat-rating.enum';

/** What the survey pages show of the ticket; every value is escaped here. */
export interface CsatPageContext {
  lang: string;
  workspaceName: string | null;
  ticketName: string | null;
}

const OPTIONS: { rating: CsatRating; face: string; key: string; color: string; border: string; background: string }[] = [
  { rating: CsatRating.GOOD, face: '&#128578;', key: 'csat.good', color: '#065F46', border: '#047857', background: '#ECFDF5' },
  { rating: CsatRating.NEUTRAL, face: '&#128528;', key: 'csat.neutral', color: '#374151', border: '#6B7280', background: '#F3F4F6' },
  { rating: CsatRating.BAD, face: '&#128577;', key: 'csat.bad', color: '#B91C1C', border: '#B91C1C', background: '#FEF2F2' },
];

function page(lang: string, title: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="${escapeAttr(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${escapeHtml(title)}</title>
<style>
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #F3F4F6; color: #374151; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
  main { box-sizing: border-box; width: 100%; max-width: 480px; margin: 16px; padding: 32px; background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 12px; }
  .brand { margin: 0 0 24px; font-size: 18px; font-weight: 700; color: #111827; }
  h1 { margin: 0 0 8px; font-size: 22px; line-height: 30px; color: #111827; }
  p { margin: 0 0 16px; font-size: 16px; line-height: 24px; }
  fieldset { border: 0; padding: 0; margin: 0 0 24px; display: grid; gap: 8px; }
  legend { padding: 0; margin-bottom: 12px; font-size: 16px; font-weight: 700; color: #111827; }
  label { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border: 1px solid #E5E7EB; border-radius: 8px; font-size: 16px; cursor: pointer; }
  label:has(input:checked) { border-width: 2px; padding: 11px 13px; }
${OPTIONS.map((o) => `  label.${o.rating}:has(input:checked) { border-color: ${o.border}; background: ${o.background}; }`).join('\n')}
  input[type=radio] { width: 18px; height: 18px; margin: 0; accent-color: #047857; }
  input[type=radio]:focus-visible { outline: 2px solid #047857; outline-offset: 2px; }
  button { width: 100%; padding: 14px 28px; border: 0; border-radius: 8px; background: #047857; color: #FFFFFF; font-size: 16px; font-weight: 700; cursor: pointer; }
  button:hover { background: #065F46; }
  button:focus-visible { outline: 3px solid #065F46; outline-offset: 2px; }
</style></head>
<body><main>${body}</main></body></html>`;
}

function brand(context: CsatPageContext): string {
  return context.workspaceName ? `<p class="brand">${escapeHtml(context.workspaceName)}</p>` : '';
}

/**
 * Opening the link in the email only shows the choice: the rating is saved by the button.
 * Mail filters that open every link to scan it would otherwise rate on the customer's behalf.
 */
export function csatConfirmPage(context: CsatPageContext, chosen: CsatRating): string {
  const { lang } = context;
  const options = OPTIONS.map((option) => `
      <label class="${option.rating}" style="color: ${option.color};">
        <input type="radio" name="rating" value="${option.rating}"${option.rating === chosen ? ' checked' : ''} required>
        <span aria-hidden="true">${option.face}</span> ${escapeHtml(t(option.key, lang))}
      </label>`).join('');
  const ticket = context.ticketName
    ? `<p>${t('csat.page.about', lang, { ticketName: `<strong>${escapeHtml(context.ticketName)}</strong>` })}</p>`
    : '';
  return page(lang, t('csat.page.title', lang), `
    ${brand(context)}
    <h1>${escapeHtml(t('csat.page.title', lang))}</h1>
    ${ticket}
    <form method="post"><!-- to the same address, so it works behind any path prefix -->
      <fieldset>
        <legend>${escapeHtml(t('csat.question', lang))}</legend>${options}
      </fieldset>
      <button type="submit">${escapeHtml(t('csat.page.send', lang))}</button>
    </form>`);
}

export function csatThanksPage(context: CsatPageContext, alreadyResponded: boolean): string {
  const { lang } = context;
  const title = t(alreadyResponded ? 'csat.page.alreadyTitle' : 'csat.page.thanksTitle', lang);
  const body = t(alreadyResponded ? 'csat.page.alreadyBody' : 'csat.page.thanksBody', lang);
  return page(lang, title, `
    ${brand(context)}
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(body)}</p>`);
}

export function csatNotFoundPage(lang: string): string {
  return page(lang, t('csat.page.notFound', lang), `<h1>${escapeHtml(t('csat.page.notFound', lang))}</h1>`);
}
