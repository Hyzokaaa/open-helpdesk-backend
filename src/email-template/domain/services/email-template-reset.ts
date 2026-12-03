import { EmailTemplateKind } from '../email-template-kind';
import { EmailTemplateRepository } from '../repositories/email-template.repository';
import { EmailTemplateChange, textsOf } from './email-template-save';

/** Back to the app's text: removes the email's templates in those languages (all when none given). */
export class ResetEmailTemplate {
  constructor(private readonly templates: EmailTemplateRepository) {}

  async execute(props: { workspaceId: string; mailboxId: string | null; kind: EmailTemplateKind; languages?: string[] }): Promise<EmailTemplateChange[]> {
    const existing = await this.templates.findFor(props.workspaceId, props.mailboxId, props.kind);
    const removed = existing.filter((tpl) => !props.languages || props.languages.includes(tpl.lang));
    if (removed.length > 0) await this.templates.delete(removed.map((tpl) => tpl.getId()));
    return removed.map((tpl) => ({ lang: tpl.lang, before: textsOf(tpl, props.kind), after: null }));
  }
}
