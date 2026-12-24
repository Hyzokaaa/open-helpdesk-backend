import { Inject, Injectable, Logger } from '@nestjs/common';
import { CustomerEmailText, RenderCustomerEmailText } from '../../../domain/services/customer-email-text-render';
import { EmailTemplateKind } from '../../../domain/email-template-kind';
import { EmailTemplateValues } from '../../../domain/email-template-variables';
import { WorkspaceFeature } from '../../../../workspace/domain/workspace-features';
import { WorkspaceFeatureAccess } from '../../../../workspace/infrastructure/nest/services/workspace-feature-access';
import { TypeOrmEmailTemplateRepository, TypeOrmWorkspaceEmailSettingsRepository } from '../../typeorm/repositories/typeorm-email-template.repository';

/**
 * For the handlers that email customers: the workspace's wording and footer for one email. If it
 * cannot be read, the email still goes out with the app's text: a template never stops an email.
 */
@Injectable()
export class CustomerEmailTextService {
  private readonly logger = new Logger(CustomerEmailTextService.name);

  constructor(
    @Inject() private readonly templates: TypeOrmEmailTemplateRepository,
    @Inject() private readonly settings: TypeOrmWorkspaceEmailSettingsRepository,
    private readonly features: WorkspaceFeatureAccess,
  ) {}

  async forEmail(props: {
    workspaceId: string;
    mailboxId: string | null;
    kind: EmailTemplateKind;
    lang: string;
    workspaceLang?: string | null;
    values: EmailTemplateValues;
  }): Promise<CustomerEmailText> {
    try {
      // Without templates of its own, the app's text with its footer; what it wrote stays saved
      const ownWording = await this.features.isAvailable(props.workspaceId, WorkspaceFeature.EMAIL_TEMPLATES);
      return await new RenderCustomerEmailText(this.templates, this.settings).execute({ ...props, ownWording });
    } catch (error) {
      this.logger.warn(`Email template for ${props.kind} in ${props.workspaceId} not used: ${(error as Error).message}`);
      return { custom: null, footerExtra: [] };
    }
  }
}
