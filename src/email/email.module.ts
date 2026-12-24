import { TeamModule } from '../team/team.module';
import { Global, Module } from '@nestjs/common';
import { EmailTemplateModule } from '../email-template/email-template.module';
import { ConfigService } from '@nestjs/config';
import { SmtpEmailService } from './infrastructure/smtp-email.service';
import { PostmarkEmailService } from './infrastructure/postmark-email.service';
import { ResendEmailService } from './infrastructure/resend-email.service';
import { TicketCreatedHandler } from './handlers/ticket-created.handler';
import { DepartmentModule } from '../department/department.module';
import { TicketDepartmentMovedHandler } from './handlers/ticket-department-moved.handler';
import { TicketAssignedHandler } from './handlers/ticket-assigned.handler';
import { NewCommentHandler } from './handlers/new-comment.handler';
import { StatusChangedHandler } from './handlers/status-changed.handler';
import { TicketReopenedHandler } from './handlers/ticket-reopened.handler';
import { CsatSurveyHandler } from './handlers/csat-survey.handler';
import { TransferRequestHandler } from './handlers/transfer-request.handler';
import { UserModule } from '../user/user.module';
import { WorkspaceModule } from '../workspace/workspace.module';
import { NotificationModule } from '../notification/notification.module';
import { SharedModule } from '../shared/shared.module';
import { CsatModule } from '../csat/csat.module';
import { TicketModule } from '../ticket/ticket.module';
import { MailboxModule } from '../mailbox/mailbox.module';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { EMAIL_SERVICE } from './email.constants';
import { RecipientCheckingEmailService } from './infrastructure/recipient-checking-email.service';
import { InstallationRecipientCheck } from './infrastructure/installation-recipient-check';
import { NodeMailDomainLookup } from './infrastructure/dns/node-mail-domain-lookup';
import { AdminEmailController } from './infrastructure/nest/controllers/admin-email.controller';
import { CoreConfigModule } from '../config/config.module';
import { TypeOrmSystemEmailSettingsRepository } from '../config/infrastructure/typeorm/repositories/typeorm-system-email-settings.repository';

import { ProjectModule } from '../project/project.module';
import { WorkspaceLifecycleHandler } from './handlers/workspace-lifecycle.handler';
import { CustomDomainCheckHandler } from './handlers/custom-domain-check.handler';
import { AttachmentModule } from '../attachment/attachment.module';
@Global()
@Module({
  imports: [EmailTemplateModule, UserModule, WorkspaceModule, NotificationModule, SharedModule, CsatModule, TicketModule, MailboxModule, AuditLogModule, CoreConfigModule, ProjectModule, AttachmentModule, TeamModule, DepartmentModule],
  controllers: [AdminEmailController],
  providers: [
    {
      provide: EMAIL_SERVICE,
      // Whatever the provider, every email first leaves out recipients whose domain cannot receive email
      useFactory: (config: ConfigService, systemEmailRepo: TypeOrmSystemEmailSettingsRepository, recipientCheck: InstallationRecipientCheck) => {
        const provider = config.get<string>('EMAIL_PROVIDER', 'smtp');
        const service = provider === 'resend' ? new ResendEmailService(config)
          : provider === 'postmark' ? new PostmarkEmailService(config)
          : new SmtpEmailService(config, systemEmailRepo);
        return new RecipientCheckingEmailService(service, recipientCheck);
      },
      inject: [ConfigService, TypeOrmSystemEmailSettingsRepository, InstallationRecipientCheck],
    },
    NodeMailDomainLookup,
    InstallationRecipientCheck,
    TicketCreatedHandler,
    TicketDepartmentMovedHandler,
    TicketAssignedHandler,
    NewCommentHandler,
    StatusChangedHandler,
    TicketReopenedHandler,
    CsatSurveyHandler,
    TransferRequestHandler,
    WorkspaceLifecycleHandler,
    CustomDomainCheckHandler,
  ],
  exports: [EMAIL_SERVICE],
})
export class EmailModule {}
