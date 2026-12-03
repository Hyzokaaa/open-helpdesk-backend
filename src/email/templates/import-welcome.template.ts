import { actionButtonHtml, emailLayout, headlineHtml, secondaryHtml, workspaceBrand } from './base.template';
import { t } from './i18n';
import { SendEmailParams } from '../domain/email.service';
import { escapeHtml } from '../../shared/domain/sanitize-html';
import { singleLineText } from '../../shared/domain/sanitize-plain-text';

interface Data {
  to: string;
  firstName: string;
  workspaceName: string;
  resetUrl: string;
  workspaceUrl: string;
  lang: string;
}

/** Someone was added to a workspace by an import: it heads the email, as the place they join. */
export function importWelcomeEmail(data: Data): SendEmailParams {
  const html = emailLayout(data.lang, [
    headlineHtml(t('importWelcome.title', data.lang), t('importWelcome.body', data.lang, { firstName: escapeHtml(data.firstName), workspaceName: escapeHtml(data.workspaceName) })),
    actionButtonHtml(data.resetUrl, t('importWelcome.button', data.lang)),
    secondaryHtml(t('importWelcome.expiry', data.lang), t('importWelcome.accessAnytime', data.lang, { workspaceUrl: escapeHtml(data.workspaceUrl) })),
  ], { brand: workspaceBrand(data.workspaceName) });

  return {
    to: data.to,
    subject: singleLineText(t('importWelcome.subject', data.lang)),
    html,
  };
}
