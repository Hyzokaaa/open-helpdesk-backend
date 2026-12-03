import { IdGenerator } from '../../../shared/domain/id-generator';
import { DomainValidationError } from '../../../shared/domain/errors';
import { EmailTemplate } from '../entities/email-template';
import { EmailTemplateKind, EmailTemplateTexts, fieldsOf } from '../email-template-kind';
import { EMAIL_TEMPLATE_LANGUAGES } from '../email-template-builtin';
import { cleanTexts, problemsIn } from '../email-template-text';
import { EmailTemplateRepository } from '../repositories/email-template.repository';

interface Props {
  workspaceId: string;
  mailboxId: string | null;
  kind: EmailTemplateKind;
  /** The texts by language; a language left out is not touched, one with every field empty is removed. */
  languages: Record<string, EmailTemplateTexts>;
  actorId: string;
}

export interface EmailTemplateChange {
  lang: string;
  before: EmailTemplateTexts | null;
  after: EmailTemplateTexts | null;
}

export const textsOf = (tpl: EmailTemplate, kind: EmailTemplateKind): EmailTemplateTexts =>
  Object.fromEntries(fieldsOf(kind).map((field) => [field, tpl[field]])) as EmailTemplateTexts;

/**
 * Saves an email's texts, every language edited at once. Nothing is saved while any of them has
 * an unknown variable, one that means nothing in this email, a link that is not allowed or a text
 * too long. Says what each language was and is, for the audit log (which keeps the old text, so a
 * reset or an overwrite can be undone by hand).
 */
export class SaveEmailTemplate {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly templates: EmailTemplateRepository,
  ) {}

  async execute(props: Props): Promise<EmailTemplateChange[]> {
    const cleaned = Object.entries(props.languages).map(([lang, texts]) => {
      if (!EMAIL_TEMPLATE_LANGUAGES.includes(lang)) throw new DomainValidationError(`Unknown language: ${lang}`, 'invalid-template');
      return { lang, texts: cleanTexts(props.kind, texts) };
    });
    for (const { lang, texts } of cleaned) {
      const problem = problemsIn(props.kind, texts)[0];
      if (problem) throw new DomainValidationError(`${lang} ${problem.field}: ${problem.code} ${problem.detail}`, 'invalid-template');
    }

    const existing = await this.templates.findFor(props.workspaceId, props.mailboxId, props.kind);
    const changes: EmailTemplateChange[] = [];
    for (const { lang, texts } of cleaned) {
      const current = existing.find((tpl) => tpl.lang === lang) ?? null;
      const before = current ? textsOf(current, props.kind) : null;
      const empty = fieldsOf(props.kind).every((field) => !texts[field]);
      if (empty) {
        if (current) await this.templates.delete([current.getId()]);
        if (before) changes.push({ lang, before, after: null });
        continue;
      }
      const template = current ?? new EmailTemplate({
        id: this.idGenerator.create(), workspaceId: props.workspaceId, mailboxId: props.mailboxId, kind: props.kind, lang,
      });
      for (const field of fieldsOf(props.kind)) if (texts[field] !== undefined) template[field] = texts[field] ?? null;
      template.updatedById = props.actorId;
      await this.templates.save(template);
      changes.push({ lang, before, after: textsOf(template, props.kind) });
    }
    return changes;
  }
}
