import { Query } from '../../../shared/domain/query';
import { TicketCustomerNotice } from '../../../ticket/domain/enums/ticket-customer-notice.enum';
import { TicketConfirmationTemplate } from '../../../email/templates/ticket-confirmation.template';
import { NewCommentTemplate } from '../../../email/templates/new-comment.template';
import { StatusChangedTemplate } from '../../../email/templates/status-changed.template';
import { TicketReopenedTemplate } from '../../../email/templates/ticket-reopened.template';
import { CsatSurveyTemplate } from '../../../email/templates/csat-survey.template';
import { EmailTemplateKind, EmailTemplateTexts, fieldsOf } from '../../domain/email-template-kind';
import { EmailTemplateProblem, cleanTexts, problemsIn } from '../../domain/email-template-text';
import { CustomEmailText, footerLines, renderCustomText } from '../../domain/email-template-render';
import { EmailTemplateValues, sampleValues } from '../../domain/email-template-variables';
import { WorkspaceEmailSettingsRepository } from '../../domain/repositories/email-template.repository';

interface Props {
  workspaceId: string;
  workspaceName: string;
  kind: EmailTemplateKind;
  lang: string;
  /** What is on screen, saved or not; every field empty shows the app's text. */
  texts: EmailTemplateTexts;
  /** The address it is for, shown in {{mailbox_address}}. */
  mailboxAddress?: string | null;
}

export interface EmailTemplatePreview {
  subject: string;
  html: string;
  problems: EmailTemplateProblem[];
}

const SAMPLE_MESSAGE: Record<string, string> = {
  en: '<p>Thanks for the details. I restarted the print queue on floor 3: could you try printing again?</p>',
  es: '<p>Gracias por los detalles. He reiniciado la cola de impresión de la planta 3: ¿puedes volver a imprimir?</p>',
};

/** An email as the customer would get it, with made-up ticket data: for the editor and for the test email. */
export class PreviewEmailTemplateQuery implements Query<Props, EmailTemplatePreview> {
  constructor(private readonly settings: WorkspaceEmailSettingsRepository) {}

  async execute(props: Props): Promise<EmailTemplatePreview> {
    const texts = cleanTexts(props.kind, props.texts);
    const sample = sampleValues(props.lang);
    const values: EmailTemplateValues = { ...sample, workspace_name: props.workspaceName, mailbox_address: props.mailboxAddress ?? sample.mailbox_address };
    const written = fieldsOf(props.kind).some((field) => texts[field]);
    const custom = written ? renderCustomText(texts, values) : null;
    const footerExtra = footerLines(await this.settings.find(props.workspaceId), props.lang);
    return { ...renderSample(props.kind, props.lang, values, custom, footerExtra), problems: problemsIn(props.kind, texts) };
  }
}

/** The real email of that kind, filled with the sample values. */
export function renderSample(kind: EmailTemplateKind, lang: string, values: EmailTemplateValues, custom: CustomEmailText | null, footerExtra: string[]): { subject: string; html: string } {
  const base = {
    ticketName: values.ticket_title ?? '',
    ticketNumber: values.ticket_reference ?? undefined,
    ticketUrl: values.ticket_link ?? null,
    workspaceName: values.workspace_name ?? '',
    canReply: true,
    custom,
    footerExtra,
    lang,
  };
  switch (kind) {
    case TicketCustomerNotice.RECEIVED: {
      const template = new TicketConfirmationTemplate();
      return { subject: template.subject(base), html: template.html(base) };
    }
    case TicketCustomerNotice.REPLY: {
      const template = new NewCommentTemplate();
      const data = { ...base, ticketUrl: base.ticketUrl, authorName: values.agent_name ?? '', commentContent: SAMPLE_MESSAGE[lang.slice(0, 2)] ?? SAMPLE_MESSAGE.en };
      return { subject: template.subject(data), html: template.html(data) };
    }
    case TicketCustomerNotice.STATUS_CHANGED: {
      const template = new StatusChangedTemplate();
      const data = { ...base, oldStatus: 'open', newStatus: 'in-progress' };
      return { subject: template.subject(data), html: template.html(data) };
    }
    case TicketCustomerNotice.REOPENED: {
      const template = new TicketReopenedTemplate();
      const data = { ...base, reopenedBy: values.customer_name ?? '' };
      return { subject: template.subject(data), html: template.html(data) };
    }
    case TicketCustomerNotice.SATISFACTION_SURVEY: {
      const template = new CsatSurveyTemplate();
      const data = { ...base, surveyBaseUrl: '#' };
      return { subject: template.subject(data), html: template.html(data) };
    }
  }
}
