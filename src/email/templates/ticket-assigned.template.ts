import { t } from './i18n';
import { buttonHtml, dataTableHtml, emailLayout, headlineHtml, strongHtml, ticketFooter, ticketRows, workspaceBrand } from './base.template';
import { escapeHtml } from '../../shared/domain/sanitize-html';
import { singleLineText } from '../../shared/domain/sanitize-plain-text';

interface Data {
  ticketName: string;
  /** The ticket's reference (TK-000042); the first row of the data panel. */
  ticketNumber?: string;
  ticketUrl: string;
  workspaceName: string;
  lang: string;
}

interface AssignedData extends Data {
  assigneeName: string;
}

export class TicketAssignedTemplate {
  assignedSubject(data: AssignedData): string {
    return singleLineText(`[${data.workspaceName}] ${t('ticketAssigned.subject', data.lang)}: ${data.ticketName}`);
  }

  assignedHtml(data: AssignedData): string {
    const intro = t('ticketAssigned.body', data.lang, { assigneeName: strongHtml(data.assigneeName), workspaceName: escapeHtml(data.workspaceName) });
    return this.render(data, t('ticketAssigned.title', data.lang), intro);
  }

  unassignedSubject(data: Data): string {
    return singleLineText(`[${data.workspaceName}] ${t('ticketUnassigned.subject', data.lang)}: ${data.ticketName}`);
  }

  unassignedHtml(data: Data): string {
    const intro = t('ticketUnassigned.body', data.lang, { workspaceName: escapeHtml(data.workspaceName) });
    return this.render(data, t('ticketUnassigned.title', data.lang), intro);
  }

  private render(data: Data, title: string, intro: string): string {
    return emailLayout(data.lang, [
      headlineHtml(title, intro),
      dataTableHtml(ticketRows(data.lang, data.ticketNumber, data.ticketName)),
      buttonHtml(data.lang, data.ticketUrl),
    ], {
      brand: workspaceBrand(data.workspaceName),
      footer: ticketFooter(data.lang, data.ticketNumber, t('email.why.team', data.lang, { workspaceName: escapeHtml(data.workspaceName) })),
    });
  }
}
