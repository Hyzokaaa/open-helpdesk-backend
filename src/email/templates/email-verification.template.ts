import { actionButtonHtml, emailLayout, headlineHtml, secondaryHtml } from './base.template';
import { t } from './i18n';
import { escapeHtml } from '../../shared/domain/sanitize-html';
import { singleLineText } from '../../shared/domain/sanitize-plain-text';

interface Data {
  firstName: string;
  verificationUrl: string;
  lang: string;
}

export class EmailVerificationTemplate {
  subject(data: Data): string {
    return singleLineText(t('emailVerification.subject', data.lang));
  }

  html(data: Data): string {
    return emailLayout(data.lang, [
      headlineHtml(t('emailVerification.title', data.lang), t('emailVerification.body', data.lang, { firstName: escapeHtml(data.firstName) })),
      actionButtonHtml(data.verificationUrl, t('emailVerification.button', data.lang)),
      secondaryHtml(t('emailVerification.expiry', data.lang), t('emailVerification.ignore', data.lang)),
    ]);
  }
}
