import { t } from './i18n';
import { buttonHtml, dataTableHtml, EmailTone, emailLayout, headlineHtml, pillHtml, strongHtml, ticketFooter, ticketRows, workspaceBrand } from './base.template';
import { escapeHtml } from '../../shared/domain/sanitize-html';
import { singleLineText } from '../../shared/domain/sanitize-plain-text';

interface CreatedData {
  ticketName: string;
  /** The ticket's reference (TK-000042); the first row of the data panel. */
  ticketNumber?: string;
  ticketUrl: string;
  requesterName: string;
  workspaceName: string;
  lang: string;
}

interface ResolvedData {
  ticketName: string;
  /** The ticket's reference (TK-000042); the first row of the data panel. */
  ticketNumber?: string;
  ticketUrl: string;
  resolution: 'accepted' | 'rejected' | 'cancelled';
  workspaceName: string;
  lang: string;
}

const RESOLUTION_TONE: Record<ResolvedData['resolution'], EmailTone> = { accepted: 'success', rejected: 'danger', cancelled: 'neutral' };

export class TransferRequestTemplate {
  createdSubject(data: CreatedData): string {
    return singleLineText(`[${data.workspaceName}] ${t('transferRequest.subject', data.lang)}: ${data.ticketName}`);
  }

  createdHtml(data: CreatedData): string {
    const workspace = escapeHtml(data.workspaceName);
    return emailLayout(data.lang, [
      headlineHtml(t('transferRequest.title', data.lang), t('transferRequest.body', data.lang, { requesterName: strongHtml(data.requesterName), workspaceName: workspace })),
      dataTableHtml(ticketRows(data.lang, data.ticketNumber, data.ticketName)),
      buttonHtml(data.lang, data.ticketUrl),
    ], {
      brand: workspaceBrand(data.workspaceName),
      footer: ticketFooter(data.lang, data.ticketNumber, t('email.why.team', data.lang, { workspaceName: workspace })),
    });
  }

  resolvedSubject(data: ResolvedData): string {
    return singleLineText(`[${data.workspaceName}] ${t(`transferResolved.subject.${data.resolution}`, data.lang)}: ${data.ticketName}`);
  }

  resolvedHtml(data: ResolvedData): string {
    const workspace = escapeHtml(data.workspaceName);
    return emailLayout(data.lang, [
      headlineHtml(
        t(`transferResolved.title.${data.resolution}`, data.lang),
        t(`transferResolved.body.${data.resolution}`, data.lang, { ticketName: strongHtml(data.ticketName), workspaceName: workspace }),
      ),
      dataTableHtml([
        ...ticketRows(data.lang, data.ticketNumber, data.ticketName),
        { label: t('email.fieldStatus', data.lang), value: pillHtml(t(`transferResolved.status.${data.resolution}`, data.lang), RESOLUTION_TONE[data.resolution]) },
      ]),
      buttonHtml(data.lang, data.ticketUrl),
    ], {
      brand: workspaceBrand(data.workspaceName),
      footer: ticketFooter(data.lang, data.ticketNumber, t('email.why.team', data.lang, { workspaceName: workspace })),
    });
  }
}
