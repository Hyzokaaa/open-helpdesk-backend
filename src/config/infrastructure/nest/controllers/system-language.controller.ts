import { Body, Controller, Get, Inject, Patch } from '@nestjs/common';
import { IsIn, ValidateIf } from 'class-validator';
import { CurrentUser } from '../../../../shared/nest/decorators/current-user.decorator';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { AccessDeniedError } from '../../../../shared/domain/errors';
import { APP_LANGUAGES } from '../../../../shared/domain/app-languages';
import { UpdateSystemLanguage } from '../../../../user/domain/services/system-language-update';
import { TypeOrmSystemLanguageSettingsRepository } from '../../../../user/infrastructure/typeorm/repositories/typeorm-system-language-settings.repository';
import { TypeOrmAuditLogRepository } from '../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { CreateAuditLogEntry } from '../../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../../audit-log/domain/enums/audit-level.enum';

class UpdateSystemLanguageRequest {
  /** null leaves it to each visitor's browser */
  @ValidateIf((_, value) => value !== null)
  @IsIn(APP_LANGUAGES as unknown as string[])
  defaultLanguage!: string | null;
}

/** The installation's default language: its main sign-in page, and new users no workspace gave one */
@Controller('admin')
export class SystemLanguageController {
  constructor(
    @Inject() private readonly repository: TypeOrmSystemLanguageSettingsRepository,
    @Inject() private readonly idGenerator: UlidGenerator,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
  ) {}

  private ensureAdmin(user: AuthUser) {
    if (!user.isSystemAdmin) throw new AccessDeniedError('System admin required');
  }

  @Get('language')
  async get(@CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);
    return { defaultLanguage: (await this.repository.find())?.defaultLanguage ?? null };
  }

  @Patch('language')
  async update(@Body() body: UpdateSystemLanguageRequest, @CurrentUser() user: AuthUser) {
    this.ensureAdmin(user);
    const { before, after } = await new UpdateSystemLanguage(this.idGenerator, this.repository).execute(body.defaultLanguage);

    await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
      action: AuditAction.SYSTEM_LANGUAGE_UPDATED,
      entityType: 'system',
      entityId: 'language',
      userId: user.userId,
      workspaceId: null,
      metadata: { before: { defaultLanguage: before }, after: { defaultLanguage: after } },
      category: AuditCategory.SYSTEM,
      level: AuditLevel.INFO,
      source: 'ui',
    });

    return { defaultLanguage: after };
  }
}
