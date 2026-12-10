import { actionButtonHtml, emailLayout, headlineHtml, noticeHtml, paragraphsHtml } from './base.template';
import { t } from './i18n';
import { escapeHtml } from '../../shared/domain/sanitize-html';
import { singleLineText } from '../../shared/domain/sanitize-plain-text';

export type CustomDomainCheckKind = 'failing' | 'distrusted' | 'released';

interface Data {
  kind: CustomDomainCheckKind;
  workspaceName: string;
  domain: string;
  /** The day the checks started failing, already formatted for the reader. */
  failingSince: string;
  /** The workspace settings, where the domain is configured. */
  settingsUrl: string;
  lang: string;
}

/** Tells a workspace's admins that its custom domain no longer points to the installation. */
export class CustomDomainCheckTemplate {
  subject(data: Data): string {
    return singleLineText(t(`customDomainCheck.${data.kind}.subject`, data.lang, { domain: data.domain }));
  }

  html(data: Data): string {
    const vars = {
      domain: `<strong>${escapeHtml(data.domain)}</strong>`,
      workspace: escapeHtml(data.workspaceName),
      date: escapeHtml(data.failingSince),
    };
    return emailLayout(data.lang, [
      headlineHtml(t(`customDomainCheck.${data.kind}.title`, data.lang, vars)),
      noticeHtml(t(`customDomainCheck.${data.kind}.body`, data.lang, vars), { tone: data.kind === 'failing' ? 'warning' : 'danger' }),
      paragraphsHtml(t(data.kind === 'released' ? 'customDomainCheck.released.fix' : 'customDomainCheck.fix', data.lang, vars)),
      actionButtonHtml(data.settingsUrl, t('customDomainCheck.button', data.lang)),
    ], { footer: [t('email.why.admin', data.lang, { workspaceName: escapeHtml(data.workspaceName) })] });
  }
}
