import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SharedModule } from '../shared/shared.module';
import { UserModule } from '../user/user.module';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { TicketModule } from '../ticket/ticket.module';
import { CommentModule } from '../comment/comment.module';
import { AttachmentModule } from '../attachment/attachment.module';
import { OrganizationModule } from '../organization/organization.module';
import { DeletedItemsSettingsModel } from './infrastructure/typeorm/models/deleted-items-settings.model';
import { TypeOrmDeletedItemsRepository } from './infrastructure/typeorm/repositories/typeorm-deleted-items.repository';
import { TypeOrmDeletedItemsSettingsRepository } from './infrastructure/typeorm/repositories/typeorm-deleted-items-settings.repository';
import { DeletedItemsController } from './infrastructure/nest/controllers/deleted-items.controller';
import { DeletedItemsPurgeScheduler } from './infrastructure/nest/services/deleted-items-purge.scheduler';

@Module({
  imports: [
    SharedModule,
    UserModule,
    AuditLogModule,
    TicketModule,
    CommentModule,
    AttachmentModule,
    OrganizationModule,
    TypeOrmModule.forFeature([DeletedItemsSettingsModel]),
  ],
  controllers: [DeletedItemsController],
  providers: [TypeOrmDeletedItemsRepository, TypeOrmDeletedItemsSettingsRepository, DeletedItemsPurgeScheduler],
})
export class DeletedItemsModule {}
