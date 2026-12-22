import { SharedModule } from '../shared/shared.module';
import { AuditLogModule } from '../audit-log/audit-log.module';
import { UserModule } from '../user/user.module';
import { DepartmentAssignmentListener } from './infrastructure/nest/notices/department-assignment.listener';
import { Module } from '@nestjs/common';
import { TicketModule } from './ticket.module';
import { TeamModule } from '../team/team.module';
import { WorkspaceModule } from '../workspace/workspace.module';
import { NoticeModule } from '../notification/notice.module';
import { SlaBreachNoticeListener } from './infrastructure/nest/notices/sla-breach-notice.listener';

/** What follows a ticket event outside the ticket itself: personal notices sent as NoticeKinds and the department's assignment in the history; apart from TicketModule, which the notice module's mailboxes need. */
@Module({
  imports: [SharedModule, AuditLogModule, UserModule, TicketModule, TeamModule, WorkspaceModule, NoticeModule],
  providers: [SlaBreachNoticeListener, DepartmentAssignmentListener],
})
export class TicketNoticesModule {}
