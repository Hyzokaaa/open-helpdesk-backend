import { EmailTemplate } from '../entities/email-template';
import { EmailTemplateKind } from '../email-template-kind';
import { EMAIL_TEMPLATE_LANGUAGES, baseLanguage } from '../email-template-builtin';
import { EmailTemplateRepository, WorkspaceEmailSettingsRepository } from '../repositories/email-template.repository';

interface Props {
  workspaceId: string;
  /** The address the email goes out for (the ticket's mailbox), when there is one. */
  mailboxId: string | null;
  kind: EmailTemplateKind;
  /** The reader's language. */
  lang: string;
  /** The workspace's default language, the next best when the reader's is not written. */
  workspaceLang?: string | null;
}

export interface ResolvedEmailTemplate {
  source: 'mailbox' | 'workspace';
  template: EmailTemplate;
}

/**
 * Which template an email uses, or null for the app's own text. The most specific wins, even in
 * another language: the address's texts (while it has them on), then the workspace's, then the
 * app. Within one of them: the reader's language, then the workspace's, then whichever is written,
 * because what the workspace wrote is what it wants said (as with its own ticket statuses).
 */
export class ResolveEmailTemplate {
  constructor(
    private readonly templates: EmailTemplateRepository,
    private readonly settings: WorkspaceEmailSettingsRepository,
  ) {}

  async execute(props: Props): Promise<ResolvedEmailTemplate | null> {
    if (props.mailboxId) {
      const settings = await this.settings.find(props.workspaceId);
      if (settings?.mailboxesWithOwnTemplates.includes(props.mailboxId)) {
        const own = pickLanguage(await this.templates.findFor(props.workspaceId, props.mailboxId, props.kind), props.lang, props.workspaceLang);
        if (own) return { source: 'mailbox', template: own };
      }
    }
    const workspace = pickLanguage(await this.templates.findFor(props.workspaceId, null, props.kind), props.lang, props.workspaceLang);
    return workspace ? { source: 'workspace', template: workspace } : null;
  }
}

/** The reader's language, then the workspace's, then the app's order of languages, then any. */
export function pickLanguage(templates: EmailTemplate[], lang: string, workspaceLang?: string | null): EmailTemplate | null {
  if (templates.length === 0) return null;
  const order = [baseLanguage(lang), ...(workspaceLang ? [baseLanguage(workspaceLang)] : []), ...EMAIL_TEMPLATE_LANGUAGES];
  for (const wanted of order) {
    const found = templates.find((tpl) => baseLanguage(tpl.lang) === wanted);
    if (found) return found;
  }
  return templates[0];
}
