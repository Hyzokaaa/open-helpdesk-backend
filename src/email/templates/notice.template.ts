import { t } from './i18n';
import { actionButtonHtml, emailLayout, headlineHtml, paragraphsHtml } from './base.template';
import { escapeHtml } from '../../shared/domain/sanitize-html';
import { singleLineText } from '../../shared/domain/sanitize-plain-text';

interface Data {
  lang: string;
  /** The notice, already in the reader's language. */
  headline: string;
  action: string;
  /** More lines under the headline, one paragraph each (plain text); none when the kind has none. */
  body?: string[];
  url: string;
  /** Sent whatever the reader chose: it says so instead of where to turn it off. */
  mandatory: boolean;
}

/** One email for every kind of notice that is not about a ticket (NoticeKind). */
export class NoticeTemplate {
  subject(data: Data): string {
    return singleLineText(data.headline);
  }

  html(data: Data): string {
    const footer = data.mandatory ? t('notice.mandatory', data.lang) : t('notice.manage', data.lang);
    return emailLayout(data.lang, [
      headlineHtml(escapeHtml(data.headline)),
      paragraphsHtml(...(data.body ?? []).map((line) => escapeHtml(line))),
      actionButtonHtml(data.url, escapeHtml(data.action)),
    ], { footer: [footer] });
  }
}
