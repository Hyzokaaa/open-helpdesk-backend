import { Module, forwardRef } from '@nestjs/common';
import { AdminWorkspaceDirectoryController } from './infrastructure/nest/controllers/admin-workspace-directory.controller';
import { NodeMailDnsLookup } from '../email/infrastructure/dns/node-mail-dns-lookup';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SharedModule } from '../shared/shared.module';
import { UserModule } from '../user/user.module';
// Note: circular dependency with UserModule — both use forwardRef
import { AccountModule } from '../account/account.module';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { MailboxModule } from '../mailbox/mailbox.module';
import { ProjectModule } from '../project/project.module';
import { TicketStatusModule } from '../ticket-status/ticket-status.module';
import { WorkspaceModel } from './infrastructure/typeorm/models/workspace.model';
import { WorkspaceSlugAliasModel } from './infrastructure/typeorm/models/workspace-slug-alias.model';
import { WorkspaceMemberModel } from './infrastructure/typeorm/models/workspace-member.model';
import { WorkspaceInvitationModel } from './infrastructure/typeorm/models/workspace-invitation.model';
import { TypeOrmWorkspaceRepository } from './infrastructure/typeorm/repositories/typeorm-workspace.repository';
import { TypeOrmWorkspaceMemberRepository } from './infrastructure/typeorm/repositories/typeorm-workspace-member.repository';
import { TypeOrmWorkspaceInvitationRepository } from './infrastructure/typeorm/repositories/typeorm-workspace-invitation.repository';
import { WorkspaceEmailSenderModel } from './infrastructure/typeorm/models/workspace-email-sender.model';
import { TypeOrmWorkspaceEmailSenderRepository } from './infrastructure/typeorm/repositories/typeorm-workspace-email-sender.repository';
import { WorkspaceController } from './infrastructure/nest/controllers/workspace.controller';
import { WorkspaceInvitationController } from './infrastructure/nest/controllers/workspace-invitation.controller';
import { WorkspaceImportController } from './infrastructure/nest/controllers/workspace-import.controller';
import { InvitationPublicController } from './infrastructure/nest/controllers/invitation-public.controller';
import { DomainCheckController } from './infrastructure/nest/controllers/domain-check.controller';
import { WorkspaceCreationSettingsController } from './infrastructure/nest/controllers/workspace-creation-settings.controller';
import { WorkspaceCreationSettingsModel } from './infrastructure/typeorm/models/workspace-creation-settings.model';
import { WorkspaceImportLinkModel } from './infrastructure/typeorm/models/workspace-import-link.model';
import { TypeOrmWorkspaceCreationSettingsRepository } from './infrastructure/typeorm/repositories/typeorm-workspace-creation-settings.repository';
import { WorkspaceAnalyticsSettingsModel } from './infrastructure/typeorm/models/workspace-analytics-settings.model';
import { TypeOrmWorkspaceAnalyticsSettingsRepository } from './infrastructure/typeorm/repositories/typeorm-workspace-analytics-settings.repository';
import { WorkspaceAnalyticsController } from './infrastructure/nest/controllers/workspace-analytics.controller';
import { WorkspaceFrontendResolver } from '../shared/infrastructure/workspace-frontend-resolver';
import { WorkspaceOpeningGateResolver } from './infrastructure/nest/services/workspace-opening-gate.resolver';
import { WorkspacePurgeScheduler } from './infrastructure/nest/services/workspace-purge.scheduler';
import { CustomDomainCheckScheduler } from './infrastructure/nest/services/custom-domain-check.scheduler';
import { InvitationExpiryScheduler } from './infrastructure/nest/services/invitation-expiry.scheduler';
import { NotificationModule } from '../notification/notification.module';
import { WorkspaceTicketReferenceModel } from './infrastructure/typeorm/models/workspace-ticket-reference.model';
import { AdminSuspensionController } from './infrastructure/nest/controllers/admin-suspension.controller';
import { AdminUserController } from './infrastructure/nest/controllers/admin-user.controller';
import { TypeOrmWorkspaceTicketReferenceRepository } from './infrastructure/typeorm/repositories/typeorm-workspace-ticket-reference.repository';

@Module({
  imports: [
    SharedModule,
    forwardRef(() => UserModule),
    AccountModule,
    AuditLogModule,
    NotificationModule,
    MailboxModule,
    forwardRef(() => ProjectModule),
    TicketStatusModule,
    TypeOrmModule.forFeature([WorkspaceModel, WorkspaceSlugAliasModel, WorkspaceMemberModel, WorkspaceInvitationModel, WorkspaceEmailSenderModel, WorkspaceCreationSettingsModel, WorkspaceImportLinkModel, WorkspaceAnalyticsSettingsModel, WorkspaceTicketReferenceModel]),
  ],
  controllers: [AdminWorkspaceDirectoryController, AdminSuspensionController, AdminUserController, WorkspaceController, WorkspaceInvitationController, WorkspaceImportController, InvitationPublicController, DomainCheckController, WorkspaceCreationSettingsController, WorkspaceAnalyticsController],
  providers: [NodeMailDnsLookup, WorkspaceOpeningGateResolver, TypeOrmWorkspaceRepository, TypeOrmWorkspaceMemberRepository, TypeOrmWorkspaceInvitationRepository, TypeOrmWorkspaceEmailSenderRepository, TypeOrmWorkspaceCreationSettingsRepository, TypeOrmWorkspaceAnalyticsSettingsRepository, WorkspaceFrontendResolver, WorkspacePurgeScheduler, CustomDomainCheckScheduler, InvitationExpiryScheduler, TypeOrmWorkspaceTicketReferenceRepository],
  exports: [TypeOrmWorkspaceRepository, TypeOrmWorkspaceMemberRepository, TypeOrmWorkspaceInvitationRepository, TypeOrmWorkspaceEmailSenderRepository, TypeOrmWorkspaceCreationSettingsRepository, TypeOrmWorkspaceAnalyticsSettingsRepository, WorkspaceFrontendResolver, TypeOrmWorkspaceTicketReferenceRepository],
})
export class WorkspaceModule {}
