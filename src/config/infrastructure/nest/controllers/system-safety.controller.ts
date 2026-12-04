import { Body, Controller, Get, Inject, Patch } from '@nestjs/common';
import { IsIn, IsObject, IsOptional } from 'class-validator';
import { MailWhileSuspended } from '../../../domain/enums/mail-while-suspended.enum';
import { CurrentUser } from '../../../../shared/nest/decorators/current-user.decorator';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { AccessDeniedError } from '../../../../shared/domain/errors';
import { TypeOrmAuditLogRepository } from '../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { CreateAuditLogEntry } from '../../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../../audit-log/domain/enums/audit-level.enum';
import { NEW_WORKSPACE_DAYS, SystemSafetySettings } from '../../../domain/entities/system-safety-settings';
import { MAX_ABUSE_LIMIT, MIN_ABUSE_LIMIT, UpdateSystemSafety } from '../../../domain/services/system-safety-settings-update';
import { TypeOrmSystemSafetySettingsRepository } from '../../typeorm/repositories/typeorm-system-safety-settings.repository';

class UpdateSystemSafetyRequest {
  @IsOptional()
  @IsIn(Object.values(MailWhileSuspended))
  mailWhileSuspended?: MailWhileSuspended;

  /** Checked field by field by the domain */
  @IsOptional()
  @IsObject()
  abuseAlerts?: Record<string, unknown>;
}

/** How the installation protects itself from misuse: email received while suspended, and the alerts on suspicious activity */
@Controller('admin')
export class SystemSafetyController {
  constructor(
    @Inject() private readonly repository: TypeOrmSystemSafetySettingsRepository,
    @Inject() private readonly idGenerator: UlidGenerator,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
  ) {}

  private ensureAdmin(user: AuthUser) {
    if (!user.isSystemAdmin) throw new AccessDeniedError('System admin required');
  }

  @Get('safety')
  async get(@CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);
    const settings = (await this.repository.find()) ?? SystemSafetySettings.defaults('');
    return {
      mailWhileSuspended: settings.mailWhileSuspended,
      abuseAlerts: settings.abuseAlerts,
      abuseAlertLimits: { min: MIN_ABUSE_LIMIT, max: MAX_ABUSE_LIMIT, newWorkspaceDays: NEW_WORKSPACE_DAYS },
    };
  }

  @Patch('safety')
  async update(@Body() body: UpdateSystemSafetyRequest, @CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);
    const { before, after } = await new UpdateSystemSafety(this.idGenerator, this.repository).execute({ mailWhileSuspended: body.mailWhileSuspended, abuseAlerts: body.abuseAlerts });

    if (JSON.stringify(before) !== JSON.stringify(after)) {
      await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
        action: AuditAction.SYSTEM_SAFETY_UPDATED,
        entityType: 'system',
        entityId: 'safety',
        userId: user.userId,
        workspaceId: null,
        metadata: { before, after },
        category: AuditCategory.SECURITY,
        // Turning the alerts off leaves abuse unnoticed: worth a warning
        level: before.abuseAlerts.enabled && !after.abuseAlerts.enabled ? AuditLevel.WARNING : AuditLevel.INFO,
        source: 'ui',
      });
    }

    return this.get(user);
  }
}
