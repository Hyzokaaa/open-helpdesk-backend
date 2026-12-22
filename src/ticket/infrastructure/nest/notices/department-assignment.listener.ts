import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { TypeOrmTicketRepository } from '../../typeorm/repositories/typeorm-ticket.repository';
import { TypeOrmTeamRepository } from '../../../../team/infrastructure/typeorm/repositories/typeorm-team.repository';
import { TypeOrmUserRepository } from '../../../../user/infrastructure/typeorm/repositories/typeorm-user.repository';
import { TypeOrmAuditLogRepository } from '../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { CreateAuditLogEntry } from '../../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../../audit-log/domain/enums/audit-level.enum';
import { TicketCreatedEvent } from '../../../../email/domain/events';
import { DescribeTicketAssignees } from '../../../domain/services/ticket-assignees-describe';

/** A ticket its department assigned on arrival says so in its history, whatever way it came in. */
@Injectable()
export class DepartmentAssignmentListener {
  private readonly logger = new Logger(DepartmentAssignmentListener.name);

  constructor(
    private readonly tickets: TypeOrmTicketRepository,
    private readonly teams: TypeOrmTeamRepository,
    private readonly users: TypeOrmUserRepository,
    private readonly idGenerator: UlidGenerator,
    private readonly auditLogs: TypeOrmAuditLogRepository,
  ) {}

  @OnEvent('ticket.created')
  async onCreated(event: TicketCreatedEvent): Promise<void> {
    if (!event.assignedByDepartment && !event.departmentSkipped?.length) return;
    try {
      const ticket = await this.tickets.findById(event.ticketId);
      if (!ticket) return;
      const describe = new DescribeTicketAssignees(this.users, this.teams);
      const assignee = event.assignedByDepartment ? await describe.execute(ticket.assignees) : null;
      // Who the setting named but did not give it to, because they asked for it: the history says so
      const skipped = event.departmentSkipped?.length
        ? { skippedForRequester: await describe.execute(event.departmentSkipped), requester: await describe.execute([{ type: 'agent', id: ticket.reporterId }]) }
        : {};
      await new CreateAuditLogEntry(this.idGenerator, this.auditLogs).execute({
        action: AuditAction.TICKET_ASSIGNED,
        category: AuditCategory.TICKET,
        level: AuditLevel.INFO,
        source: 'system',
        entityType: 'ticket',
        entityId: event.ticketId,
        userId: null,
        workspaceId: event.workspaceId,
        metadata: { ticketName: ticket.name, before: { assignee: null }, after: { assignee }, ...(assignee && { added: assignee }), reason: 'department', ...skipped },
      });
    } catch (error) {
      this.logger.warn(`Recording the department's assignment of ticket ${event.ticketId} failed: ${(error as Error).message}`);
    }
  }
}
