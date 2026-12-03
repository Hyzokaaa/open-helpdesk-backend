import { actionButtonHtml, emailLayout, headlineHtml, paragraphsHtml } from './base.template';
import { t } from './i18n';
import { escapeHtml } from '../../shared/domain/sanitize-html';
import { singleLineText } from '../../shared/domain/sanitize-plain-text';

export type WorkspaceLifecycleKind = 'deleted' | 'reminder' | 'restored';

interface Data {
  kind: WorkspaceLifecycleKind;
  workspaceName: string;
  /** The day it will be erased, already formatted for the reader. */
  purgeDate: string | null;
  /** Whether the reader can restore it (its owner); admins are only informed. */
  canRestore: boolean;
  /** Where the owner finds the deleted workspace to restore it. */
  restoreUrl: string;
  lang: string;
}

/** Deletion, last reminder before the purge, and restore of a workspace. */
export class WorkspaceLifecycleTemplate {
  subject(data: Data): string {
    return singleLineText(t(`workspaceLifecycle.${data.kind}.subject`, data.lang, { workspace: data.workspaceName }));
  }

  html(data: Data): string {
    // The day it is erased stands out in bold dark red (danger), never by colour alone
    const date = data.purgeDate ? `<strong style="color: #B91C1C; font-weight: bold;">${escapeHtml(data.purgeDate)}</strong>` : '';
    const vars = { workspace: escapeHtml(data.workspaceName), date };
    const canRestore = data.canRestore && data.kind !== 'restored';
    return emailLayout(data.lang, [
      headlineHtml(t(`workspaceLifecycle.${data.kind}.title`, data.lang, vars)),
      paragraphsHtml(
        t(`workspaceLifecycle.${data.kind}.body`, data.lang, vars),
        canRestore ? t('workspaceLifecycle.restoreHint', data.lang, vars) : '',
      ),
      canRestore ? actionButtonHtml(data.restoreUrl, t('workspaceLifecycle.restoreButton', data.lang)) : '',
    ], { footer: [t('email.why.admin', data.lang, { workspaceName: escapeHtml(data.workspaceName) })] });
  }
}
