import { emailLayout, headlineHtml, secondaryHtml } from './base.template';
import { t } from './i18n';
import { escapeHtml } from '../../shared/domain/sanitize-html';
import { singleLineText } from '../../shared/domain/sanitize-plain-text';

interface Data {
  firstName: string;
  newEmail: string;
  /** Who changed it: the workspace whose admin did. */
  workspaceName: string;
  lang: string;
}

/**
 * Sent to the old address when an admin changes someone's sign-in email: if it was not expected,
 * the person still hears of it where they used to sign in.
 */
export class LoginEmailChangedTemplate {
  subject(data: Data): string {
    return singleLineText(t('loginEmailChanged.subject', data.lang));
  }

  html(data: Data): string {
    return emailLayout(data.lang, [
      headlineHtml(
        t('loginEmailChanged.title', data.lang),
        t('loginEmailChanged.body', data.lang, {
          firstName: escapeHtml(data.firstName),
          newEmail: escapeHtml(data.newEmail),
          workspaceName: escapeHtml(data.workspaceName),
        }),
      ),
      secondaryHtml(t('loginEmailChanged.signedOut', data.lang), t('loginEmailChanged.unexpected', data.lang)),
    ]);
  }
}
