import { t } from './i18n';
import { buttonHtml, dataTableHtml, EmailTone, emailLayout, headlineHtml, pillHtml, strongHtml, ticketFooter, ticketRows, workspaceBrand } from './base.template';
import { escapeHtml } from '../../shared/domain/sanitize-html';
import { singleLineText } from '../../shared/domain/sanitize-plain-text';

interface Data {
  ticketName: string;
  /** The ticket's reference (TK-000042); the first row of the data panel. */
  ticketNumber?: string;
  ticketUrl: string;
  reporterName: string;
  priority: string;
  /** The category's display name; empty hides the row. */
  category: string;
  workspaceName: string;
  /** The reader's department it was moved to: worded as a move, not as a new ticket. */
  movedToDepartment?: string;
  lang: string;
}

const PRIORITY_TONE: Record<string, EmailTone> = { high: 'warning', critical: 'danger' };

export class TicketCreatedTemplate {
  subject(data: Data): string {
    const what = data.movedToDepartment ? t('ticketMoved.subject', data.lang, { departmentName: data.movedToDepartment }) : t('ticketCreated.subject', data.lang);
    return singleLineText(`[${data.workspaceName}] ${what}: ${data.ticketName}`);
  }

  html(data: Data): string {
    const workspace = escapeHtml(data.workspaceName);
    return emailLayout(data.lang, [
      data.movedToDepartment
        ? headlineHtml(t('ticketMoved.title', data.lang), t('ticketMoved.body', data.lang, { departmentName: strongHtml(data.movedToDepartment), workspaceName: workspace }))
        : headlineHtml(t('ticketCreated.title', data.lang), t('ticketCreated.body', data.lang, { reporterName: strongHtml(data.reporterName), workspaceName: workspace })),
      dataTableHtml([
        ...ticketRows(data.lang, data.ticketNumber, data.ticketName),
        { label: t('ticketCreated.fieldPriority', data.lang), value: pillHtml(t(`priority.${data.priority}`, data.lang), PRIORITY_TONE[data.priority] ?? 'neutral') },
        { label: t('ticketCreated.fieldCategory', data.lang), value: data.category ? escapeHtml(data.category) : '' },
      ]),
      buttonHtml(data.lang, data.ticketUrl),
    ], {
      brand: workspaceBrand(data.workspaceName),
      footer: ticketFooter(data.lang, data.ticketNumber, t('email.why.team', data.lang, { workspaceName: workspace })),
    });
  }
}
