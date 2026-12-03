import { actionButtonHtml, emailLayout, headlineHtml, secondaryHtml } from './base.template';
import { t } from './i18n';
import { escapeHtml } from '../../shared/domain/sanitize-html';
import { singleLineText } from '../../shared/domain/sanitize-plain-text';

interface Data {
  firstName: string;
  resetUrl: string;
  lang: string;
}

export class PasswordResetTemplate {
  subject(data: Data): string {
    return singleLineText(t('passwordReset.subject', data.lang));
  }

  html(data: Data): string {
    return emailLayout(data.lang, [
      headlineHtml(t('passwordReset.title', data.lang), t('passwordReset.body', data.lang, { firstName: escapeHtml(data.firstName) })),
      actionButtonHtml(data.resetUrl, t('passwordReset.button', data.lang)),
      secondaryHtml(t('passwordReset.expiry', data.lang), t('passwordReset.ignore', data.lang)),
    ]);
  }
}
