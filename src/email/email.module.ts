import { Global, Module } from '@nestjs/common';
import { EmailTemplateModule } from '../email-template/email-template.module';
import { ConfigService } from '@nestjs/config';
import { SmtpEmailService } from './infrastructure/smtp-email.service';
import { PostmarkEmailService } from './infrastructure/postmark-email.service';
import { ResendEmailService } from './infrastructure/resend-email.service';
import { TicketCreatedHandler } from './handlers/ticket-created.handler';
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
import { AdminEmailController } from './infrastructure/nest/controllers/admin-email.controller';
import { CoreConfigModule } from '../config/config.module';
import { TypeOrmSystemEmailSettingsRepository } from '../config/infrastructure/typeorm/repositories/typeorm-system-email-settings.repository';

import { ProjectModule } from '../project/project.module';
import { WorkspaceLifecycleHandler } from './handlers/workspace-lifecycle.handler';
import { CustomDomainCheckHandler } from './handlers/custom-domain-check.handler';
import { AttachmentModule } from '../attachment/attachment.module';
@Global()
@Module({
  imports: [EmailTemplateModule, UserModule, WorkspaceModule, NotificationModule, SharedModule, CsatModule, TicketModule, MailboxModule, AuditLogModule, CoreConfigModule, ProjectModule, AttachmentModule],
  controllers: [AdminEmailController],
  providers: [
    {
      provide: EMAIL_SERVICE,
      useFactory: (config: ConfigService, systemEmailRepo: TypeOrmSystemEmailSettingsRepository) => {
        const provider = config.get<string>('EMAIL_PROVIDER', 'smtp');
        if (provider === 'resend') {
          return new ResendEmailService(config);
        }
        if (provider === 'postmark') {
          return new PostmarkEmailService(config);
        }
        return new SmtpEmailService(config, systemEmailRepo);
      },
      inject: [ConfigService, TypeOrmSystemEmailSettingsRepository],
    },
    TicketCreatedHandler,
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
