import { TicketTeamParticipantModel } from './infrastructure/typeorm/models/ticket-team-participant.model';
import { TypeOrmTicketTeamParticipantRepository } from './infrastructure/typeorm/repositories/typeorm-ticket-team-participant.repository';
import { TeamDeletedListener } from './infrastructure/nest/services/team-deleted.listener';
import { TicketLastActivitySubscriber } from './infrastructure/typeorm/subscribers/ticket-last-activity.subscriber';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SharedModule } from '../shared/shared.module';
import { UserModule } from '../user/user.module';
import { WorkspaceModule } from '../workspace/workspace.module';
import { WorkspaceWriteGateResolver } from '../workspace/infrastructure/nest/services/workspace-write-gate.resolver';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { CustomFieldModule } from '../custom-field/custom-field.module';
import { AttachmentModule } from '../attachment/attachment.module';
import { attachmentUploadOptions } from '../attachment/infrastructure/nest/attachment-upload-limit';
import { ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { DepartmentModule } from '../department/department.module';
import { OrganizationModule } from '../organization/organization.module';
import { ProjectModule } from '../project/project.module';
import { TagModule } from '../tag/tag.module';
import { TicketStatusModule } from '../ticket-status/ticket-status.module';
import { TicketAssigneeModel } from './infrastructure/typeorm/models/ticket-assignee.model';
import { TicketModel } from './infrastructure/typeorm/models/ticket.model';
import { TicketParticipantModel } from './infrastructure/typeorm/models/ticket-participant.model';
import { TicketPortalAccessModel } from './infrastructure/typeorm/models/ticket-portal-access.model';
import { EmailQuoteModel } from './infrastructure/typeorm/models/email-quote.model';
import { TypeOrmEmailQuoteRepository } from './infrastructure/typeorm/repositories/typeorm-email-quote.repository';
import { TransferRequestModel } from './infrastructure/typeorm/models/transfer-request.model';
import { TicketDescriptionEditModel } from './infrastructure/typeorm/models/ticket-description-edit.model';
import { TicketAiResultModel } from './infrastructure/typeorm/models/ticket-ai-result.model';
import { TypeOrmTicketAiResultRepository } from './infrastructure/typeorm/repositories/typeorm-ticket-ai-result.repository';
import { CommentModel } from '../comment/infrastructure/typeorm/models/comment.model';
import { TypeOrmTicketRepository } from './infrastructure/typeorm/repositories/typeorm-ticket.repository';
import { TypeOrmTicketParticipantRepository } from './infrastructure/typeorm/repositories/typeorm-ticket-participant.repository';
import { TypeOrmTicketPortalAccessRepository } from './infrastructure/typeorm/repositories/typeorm-ticket-portal-access.repository';
import { PortalAccessCleanupService } from './infrastructure/nest/services/portal-access-cleanup.service';
import { TypeOrmTransferRequestRepository } from './infrastructure/typeorm/repositories/typeorm-transfer-request.repository';
import { TypeOrmTicketDescriptionEditRepository } from './infrastructure/typeorm/repositories/typeorm-ticket-description-edit.repository';
import { TypeOrmCommentRepository } from '../comment/infrastructure/typeorm/repositories/typeorm-comment.repository';
import { TicketController } from './infrastructure/nest/controllers/ticket.controller';
import { PortalController } from './infrastructure/nest/controllers/portal.controller';
import { PortalLinkController } from './infrastructure/nest/controllers/portal-link.controller';
import { SlaBreachCheckerService } from './infrastructure/nest/services/sla-breach-checker.service';
import { TransferRequestExpiryService } from './infrastructure/nest/services/transfer-request-expiry.service';

@Module({
  imports: [SharedModule, UserModule, WorkspaceModule, AuditLogModule, CustomFieldModule, AttachmentModule, MulterModule.registerAsync({ inject: [ConfigService], useFactory: attachmentUploadOptions }), DepartmentModule, OrganizationModule, ProjectModule, TagModule, TicketStatusModule, TypeOrmModule.forFeature([TicketModel, TicketAssigneeModel, TicketTeamParticipantModel, TicketParticipantModel, TicketPortalAccessModel, EmailQuoteModel, TransferRequestModel, TicketDescriptionEditModel, TicketAiResultModel, CommentModel])],
  controllers: [TicketController, PortalController, PortalLinkController],
  providers: [WorkspaceWriteGateResolver, TicketLastActivitySubscriber, TypeOrmTicketRepository, TypeOrmTicketTeamParticipantRepository, TypeOrmTicketParticipantRepository, TypeOrmTicketPortalAccessRepository, TypeOrmEmailQuoteRepository, TypeOrmTransferRequestRepository, TypeOrmTicketDescriptionEditRepository, TypeOrmTicketAiResultRepository, TypeOrmCommentRepository, SlaBreachCheckerService, TransferRequestExpiryService, PortalAccessCleanupService, TeamDeletedListener],
  exports: [TicketStatusModule, TypeOrmTicketRepository, TypeOrmTicketTeamParticipantRepository, TypeOrmTicketParticipantRepository, TypeOrmTicketPortalAccessRepository, TypeOrmEmailQuoteRepository, TypeOrmTransferRequestRepository, TypeOrmTicketDescriptionEditRepository, TypeOrmTicketAiResultRepository],
})
export class TicketModule {}
