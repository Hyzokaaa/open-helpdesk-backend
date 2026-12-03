import { Body, Controller, Get, Inject, Patch } from '@nestjs/common';
import { IsIn, IsOptional, ValidateIf } from 'class-validator';
import { CurrentUser } from '../../../../shared/nest/decorators/current-user.decorator';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { AccessDeniedError } from '../../../../shared/domain/errors';
import { TypeOrmAuditLogRepository } from '../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { CreateAuditLogEntry } from '../../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../../audit-log/domain/enums/audit-level.enum';
import { DEFAULT_TICKET_OPEN_MODE, TicketOpenMode } from '../../../domain/enums/ticket-open-mode.enum';
import { UpdateSystemInterface } from '../../../domain/services/system-interface-settings-update';
import { TypeOrmSystemInterfaceSettingsRepository } from '../../typeorm/repositories/typeorm-system-interface-settings.repository';

class UpdateSystemInterfaceRequest {
  /** null goes back to the default */
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsIn(Object.values(TicketOpenMode))
  ticketOpenMode?: TicketOpenMode | null;
}

/** How the installation's app behaves for everyone, unless a workspace or a person chooses otherwise */
@Controller('admin')
export class SystemInterfaceController {
  constructor(
    @Inject() private readonly repository: TypeOrmSystemInterfaceSettingsRepository,
    @Inject() private readonly idGenerator: UlidGenerator,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
  ) {}

  private ensureAdmin(user: AuthUser) {
    if (!user.isSystemAdmin) throw new AccessDeniedError('System admin required');
  }

  @Get('interface')
  async get(@CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);
    return { ticketOpenMode: (await this.repository.find())?.ticketOpenMode ?? DEFAULT_TICKET_OPEN_MODE };
  }

  @Patch('interface')
  async update(@Body() body: UpdateSystemInterfaceRequest, @CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);
    const { before, after } = await new UpdateSystemInterface(this.idGenerator, this.repository).execute({ ticketOpenMode: body.ticketOpenMode });

    await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
      action: AuditAction.SYSTEM_INTERFACE_UPDATED,
      entityType: 'system',
      entityId: 'interface',
      userId: user.userId,
      workspaceId: null,
      metadata: { before: { ticketOpenMode: before }, after: { ticketOpenMode: after } },
      category: AuditCategory.SYSTEM,
      level: AuditLevel.INFO,
      source: 'ui',
    });

    return { ticketOpenMode: after ?? DEFAULT_TICKET_OPEN_MODE };
  }
}
