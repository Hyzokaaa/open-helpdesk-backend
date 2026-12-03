import { Query } from '../../../shared/domain/query';
import { EMAIL_TEMPLATE_KINDS, EmailTemplateField, EmailTemplateKind, FIELD_LIMITS, fieldsOf } from '../../domain/email-template-kind';
import { EMAIL_TEMPLATE_LANGUAGES } from '../../domain/email-template-builtin';
import { EMAIL_TEMPLATE_VARIABLES, EmailTemplateVariable, variableAvailable } from '../../domain/email-template-variables';
import { EmailTemplateRepository, WorkspaceEmailSettingsRepository } from '../../domain/repositories/email-template.repository';

interface Props {
  workspaceId: string;
}

export interface EmailTemplateListItem {
  kind: EmailTemplateKind;
  fields: EmailTemplateField[];
  /** The languages the workspace wrote it in; empty: the app's text. */
  languages: string[];
  updatedAt: string | null;
  /** Addresses with their own text for it, and in which languages. */
  mailboxes: { mailboxId: string; languages: string[] }[];
}

export interface EmailTemplatesResponse {
  templates: EmailTemplateListItem[];
  /** The languages a template can be written in. */
  languages: string[];
  /** Which variables each email can use (the rest are refused there). */
  variables: { name: EmailTemplateVariable; kinds: EmailTemplateKind[] }[];
  limits: Record<EmailTemplateField, number>;
  footer: { phone: string | null; website: string | null; hours: Record<string, string> };
  /** The addresses that use their own texts. */
  mailboxesWithOwnTemplates: string[];
}

/** The emails a workspace can word, what it wrote of each, its footer and the rules the editor follows. */
export class ListEmailTemplatesQuery implements Query<Props, EmailTemplatesResponse> {
  constructor(
    private readonly templates: EmailTemplateRepository,
    private readonly settings: WorkspaceEmailSettingsRepository,
  ) {}

  async execute(props: Props): Promise<EmailTemplatesResponse> {
    const all = await this.templates.findByWorkspace(props.workspaceId);
    const settings = await this.settings.find(props.workspaceId);
    return {
      templates: EMAIL_TEMPLATE_KINDS.map((kind) => {
        const mine = all.filter((tpl) => tpl.kind === kind && tpl.mailboxId === null);
        const byMailbox = new Map<string, string[]>();
        for (const tpl of all) if (tpl.kind === kind && tpl.mailboxId) byMailbox.set(tpl.mailboxId, [...(byMailbox.get(tpl.mailboxId) ?? []), tpl.lang]);
        const updated = mine.map((tpl) => tpl.updatedAt?.getTime() ?? 0).sort((a, b) => b - a)[0];
        return {
          kind,
          fields: fieldsOf(kind),
          languages: mine.map((tpl) => tpl.lang).sort(),
          updatedAt: updated ? new Date(updated).toISOString() : null,
          mailboxes: [...byMailbox.entries()].map(([mailboxId, languages]) => ({ mailboxId, languages: languages.sort() })),
        };
      }),
      languages: EMAIL_TEMPLATE_LANGUAGES,
      variables: EMAIL_TEMPLATE_VARIABLES.map((name) => ({ name, kinds: EMAIL_TEMPLATE_KINDS.filter((kind) => variableAvailable(name, kind)) })),
      limits: FIELD_LIMITS,
      footer: { phone: settings?.phone ?? null, website: settings?.website ?? null, hours: settings?.hours ?? {} },
      mailboxesWithOwnTemplates: settings?.mailboxesWithOwnTemplates ?? [],
    };
  }
}
