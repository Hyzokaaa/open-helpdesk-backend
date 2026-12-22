import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SharedModule } from '../shared/shared.module';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { UserModule } from '../user/user.module';
import { WorkspaceModule } from '../workspace/workspace.module';
import { MailboxModule } from '../mailbox/mailbox.module';
import { EmailTemplateModel } from './infrastructure/typeorm/models/email-template.model';
import { WorkspaceEmailSettingsModel } from './infrastructure/typeorm/models/workspace-email-settings.model';
import { TypeOrmEmailTemplateRepository, TypeOrmWorkspaceEmailSettingsRepository } from './infrastructure/typeorm/repositories/typeorm-email-template.repository';
import { EmailTemplateController } from './infrastructure/nest/controllers/email-template.controller';
import { CustomerEmailTextService } from './infrastructure/nest/services/customer-email-text.service';

/**
 * The wording a workspace gives its customer emails. The email handlers use CustomerEmailTextService;
 * the test email goes out like the real ones (SendEmailTemplateTest) with the global EMAIL_SERVICE as
 * the last resort, so this module never imports EmailModule.
 */
@Module({
  imports: [SharedModule, AuditLogModule, UserModule, WorkspaceModule, MailboxModule, TypeOrmModule.forFeature([EmailTemplateModel, WorkspaceEmailSettingsModel])],
  controllers: [EmailTemplateController],
  providers: [TypeOrmEmailTemplateRepository, TypeOrmWorkspaceEmailSettingsRepository, CustomerEmailTextService],
  exports: [CustomerEmailTextService],
})
export class EmailTemplateModule {}
