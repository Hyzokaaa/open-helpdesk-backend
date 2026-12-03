import { DomainValidationError } from '../../../shared/domain/errors';
import { singleLineText } from '../../../shared/domain/sanitize-plain-text';
import { WorkspaceEmailSettings } from '../entities/workspace-email-settings';
import { EMAIL_TEMPLATE_LANGUAGES } from '../email-template-builtin';
import { WorkspaceEmailSettingsRepository } from '../repositories/email-template.repository';

const LINE_MAX = 200;

interface FooterProps {
  workspaceId: string;
  phone?: string | null;
  website?: string | null;
  hours?: Record<string, string | null>;
}

/** Each value one line, empty → none; the website is a web address. */
export class UpdateWorkspaceEmailFooter {
  constructor(private readonly settings: WorkspaceEmailSettingsRepository) {}

  async execute(props: FooterProps): Promise<WorkspaceEmailSettings> {
    const settings = (await this.settings.find(props.workspaceId)) ?? new WorkspaceEmailSettings({ workspaceId: props.workspaceId });
    const line = (value: string | null | undefined) => {
      const clean = value ? singleLineText(value) : '';
      if (clean.length > LINE_MAX) throw new DomainValidationError(`At most ${LINE_MAX} characters`, 'invalid-footer');
      return clean || null;
    };
    if (props.phone !== undefined) settings.phone = line(props.phone);
    if (props.website !== undefined) {
      const website = line(props.website);
      if (website && !/^https?:\/\/[^\s]+\.[^\s]+$/i.test(website)) throw new DomainValidationError('The website must start with https://', 'invalid-footer');
      settings.website = website;
    }
    if (props.hours) {
      const hours = { ...settings.hours };
      for (const [lang, value] of Object.entries(props.hours)) {
        if (!EMAIL_TEMPLATE_LANGUAGES.includes(lang)) throw new DomainValidationError(`Unknown language: ${lang}`, 'invalid-footer');
        const clean = line(value);
        if (clean) hours[lang] = clean;
        else delete hours[lang];
      }
      settings.hours = hours;
    }
    await this.settings.save(settings);
    return settings;
  }
}
