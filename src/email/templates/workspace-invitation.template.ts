import { actionButtonHtml, emailLayout, headlineHtml, secondaryHtml, workspaceBrand } from './base.template';
import { t } from './i18n';
import { SendEmailParams } from '../domain/email.service';
import { escapeHtml } from '../../shared/domain/sanitize-html';
import { singleLineText } from '../../shared/domain/sanitize-plain-text';

interface Data {
  to: string;
  workspaceName: string;
  inviterName: string;
  invitationUrl: string;
  workspaceUrl: string;
  lang: string;
}

/** An invitation to a workspace: it heads the email, as the place the reader is asked to join. */
export function invitationEmail(data: Data): SendEmailParams {
  const html = emailLayout(data.lang, [
    headlineHtml(t('invitation.title', data.lang), t('invitation.body', data.lang, { inviterName: escapeHtml(data.inviterName), workspaceName: escapeHtml(data.workspaceName) })),
    actionButtonHtml(data.invitationUrl, t('invitation.button', data.lang)),
    secondaryHtml(t('invitation.expiry', data.lang), t('invitation.accessAnytime', data.lang, { workspaceUrl: escapeHtml(data.workspaceUrl) })),
  ], { brand: workspaceBrand(data.workspaceName) });

  return {
    to: data.to,
    subject: singleLineText(t('invitation.subject', data.lang)),
    html,
  };
}
