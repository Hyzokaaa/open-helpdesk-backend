import { Module } from '@nestjs/common';
import { SharedModule } from '../shared/shared.module';
import { WorkspaceModule } from '../workspace/workspace.module';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { TicketStatusModule } from './ticket-status.module';
import { TicketStatusController } from './infrastructure/nest/controllers/ticket-status.controller';

/**
 * Where the workspace's statuses are managed. Apart from TicketStatusModule, which WorkspaceModule
 * imports to seed them: the controller needs WorkspaceModule, and nothing imports this one.
 */
@Module({
  imports: [SharedModule, WorkspaceModule, AuditLogModule, TicketStatusModule],
  controllers: [TicketStatusController],
})
export class TicketStatusSettingsModule {}
