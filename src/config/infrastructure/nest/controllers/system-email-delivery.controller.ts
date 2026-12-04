import { Body, Controller, Get, Inject, Patch } from '@nestjs/common';
import { IsBoolean, IsOptional } from 'class-validator';
import { CurrentUser } from '../../../../shared/nest/decorators/current-user.decorator';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { AccessDeniedError } from '../../../../shared/domain/errors';
import { TypeOrmAuditLogRepository } from '../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { CreateAuditLogEntry } from '../../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../../audit-log/domain/enums/audit-level.enum';
import { SystemEmailDeliverySettings } from '../../../domain/entities/system-email-delivery-settings';
import { UpdateSystemEmailDelivery } from '../../../domain/services/system-email-delivery-settings-update';
import { TypeOrmSystemEmailDeliverySettingsRepository } from '../../typeorm/repositories/typeorm-system-email-delivery-settings.repository';

class UpdateSystemEmailDeliveryRequest {
  @IsOptional()
  @IsBoolean()
  checkRecipientDomain?: boolean;
}

/** How the installation sends every email, through whichever server: for now, whether recipients' domains are checked first */
@Controller('admin')
export class SystemEmailDeliveryController {
  constructor(
    @Inject() private readonly repository: TypeOrmSystemEmailDeliverySettingsRepository,
    @Inject() private readonly idGenerator: UlidGenerator,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
  ) {}

  private ensureAdmin(user: AuthUser) {
    if (!user.isSystemAdmin) throw new AccessDeniedError('System admin required');
  }

  @Get('email-delivery')
  async get(@CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);
    const settings = (await this.repository.find()) ?? SystemEmailDeliverySettings.defaults('');
    return { checkRecipientDomain: settings.checkRecipientDomain };
  }

  @Patch('email-delivery')
  async update(@Body() body: UpdateSystemEmailDeliveryRequest, @CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);
    const { before, after } = await new UpdateSystemEmailDelivery(this.idGenerator, this.repository).execute({ checkRecipientDomain: body.checkRecipientDomain });

    if (before.checkRecipientDomain !== after.checkRecipientDomain) {
      await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
        action: AuditAction.SYSTEM_EMAIL_DELIVERY_UPDATED,
        entityType: 'system',
        entityId: 'email-delivery',
        userId: user.userId,
        workspaceId: null,
        metadata: { before, after },
        category: AuditCategory.EMAIL,
        level: AuditLevel.INFO,
        source: 'ui',
      });
    }

    return after;
  }
}
