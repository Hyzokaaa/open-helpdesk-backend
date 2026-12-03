import { Query } from '../../../shared/domain/query';
import { EmailTemplateField, EmailTemplateKind, EmailTemplateTexts, fieldsOf } from '../../domain/email-template-kind';
import { EMAIL_TEMPLATE_LANGUAGES, builtinTexts } from '../../domain/email-template-builtin';
import { textsOf } from '../../domain/services/email-template-save';
import { EmailTemplateRepository } from '../../domain/repositories/email-template.repository';

interface Props {
  workspaceId: string;
  kind: EmailTemplateKind;
  /** An address's own texts; null for the workspace's. */
  mailboxId: string | null;
}

export interface EmailTemplateDetail {
  kind: EmailTemplateKind;
  mailboxId: string | null;
  fields: EmailTemplateField[];
  /** What is written, by language. */
  saved: Record<string, EmailTemplateTexts & { updatedAt: string | null; updatedById: string | null }>;
  /** The workspace's own, when this is an address's: what the address sends until it writes its own. */
  workspace: Record<string, EmailTemplateTexts> | null;
  /** The app's text in each language, to start from. */
  builtin: Record<string, EmailTemplateTexts>;
}

/** One email as the editor opens it: what is saved, what it falls back to, and the app's text. */
export class GetEmailTemplateQuery implements Query<Props, EmailTemplateDetail> {
  constructor(private readonly templates: EmailTemplateRepository) {}

  async execute(props: Props): Promise<EmailTemplateDetail> {
    const own = await this.templates.findFor(props.workspaceId, props.mailboxId, props.kind);
    const workspace = props.mailboxId ? await this.templates.findFor(props.workspaceId, null, props.kind) : null;
    return {
      kind: props.kind,
      mailboxId: props.mailboxId,
      fields: fieldsOf(props.kind),
      saved: Object.fromEntries(own.map((tpl) => [tpl.lang, {
        ...textsOf(tpl, props.kind),
        updatedAt: tpl.updatedAt?.toISOString() ?? null,
        updatedById: tpl.updatedById,
      }])),
      workspace: workspace ? Object.fromEntries(workspace.map((tpl) => [tpl.lang, textsOf(tpl, props.kind)])) : null,
      builtin: Object.fromEntries(EMAIL_TEMPLATE_LANGUAGES.map((lang) => [lang, builtinTexts(props.kind, lang)])),
    };
  }
}
