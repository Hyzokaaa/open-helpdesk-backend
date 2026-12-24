import { CustomEmailText, footerLines, renderCustomText } from '../email-template-render';
import { EmailTemplateKind } from '../email-template-kind';
import { EmailTemplateValues } from '../email-template-variables';
import { EmailTemplateRepository, WorkspaceEmailSettingsRepository } from '../repositories/email-template.repository';
import { ResolveEmailTemplate } from './email-template-resolve';

interface Props {
  workspaceId: string;
  mailboxId: string | null;
  kind: EmailTemplateKind;
  lang: string;
  workspaceLang?: string | null;
  values: EmailTemplateValues;
  /** Without them it is the app's wording, whatever is saved; the footer stays. */
  ownWording: boolean;
}

export interface CustomerEmailText {
  /** Null: the app's own wording. */
  custom: CustomEmailText | null;
  /** The workspace's footer lines (HTML), on every customer email whether worded or not. */
  footerExtra: string[];
}

/** What a customer email says in this workspace: its wording (or none) and its footer. */
export class RenderCustomerEmailText {
  constructor(
    private readonly templates: EmailTemplateRepository,
    private readonly settings: WorkspaceEmailSettingsRepository,
  ) {}

  async execute(props: Props): Promise<CustomerEmailText> {
    const resolved = props.ownWording ? await new ResolveEmailTemplate(this.templates, this.settings).execute(props) : null;
    const settings = await this.settings.find(props.workspaceId);
    return {
      custom: resolved ? renderCustomText(resolved.template, props.values) : null,
      footerExtra: footerLines(settings, props.lang),
    };
  }
}
