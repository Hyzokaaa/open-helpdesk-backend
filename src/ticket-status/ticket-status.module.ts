import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WorkspaceTicketStatusModel } from './infrastructure/typeorm/models/workspace-ticket-status.model';
import { TypeOrmWorkspaceTicketStatusRepository } from './infrastructure/typeorm/repositories/typeorm-workspace-ticket-status.repository';

/** The workspaces' ticket statuses: apart from TicketModule so workspaces can seed them without a cycle. */
@Module({
  imports: [TypeOrmModule.forFeature([WorkspaceTicketStatusModel])],
  providers: [TypeOrmWorkspaceTicketStatusRepository],
  exports: [TypeOrmWorkspaceTicketStatusRepository],
})
export class TicketStatusModule {}
