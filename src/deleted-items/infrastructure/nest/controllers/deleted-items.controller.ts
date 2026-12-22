import { Body, Controller, Get, Inject, Param, Post, Put, Query } from '@nestjs/common';
import { CurrentUser } from '../../../../shared/nest/decorators/current-user.decorator';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { AccessDeniedError, DomainValidationError } from '../../../../shared/domain/errors';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { CreateAuditLogEntry } from '../../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../../audit-log/domain/enums/audit-level.enum';
import { TypeOrmAuditLogRepository } from '../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { TypeOrmUserRepository } from '../../../../user/infrastructure/typeorm/repositories/typeorm-user.repository';
import { SummarizeUsers } from '../../../../user/domain/services/user-summarize';
import { TypeOrmTicketRepository } from '../../../../ticket/infrastructure/typeorm/repositories/typeorm-ticket.repository';
import { TypeOrmCommentRepository } from '../../../../comment/infrastructure/typeorm/repositories/typeorm-comment.repository';
import { TypeOrmAttachmentRepository } from '../../../../attachment/infrastructure/typeorm/repositories/typeorm-attachment.repository';
import { TypeOrmOrganizationRepository } from '../../../../organization/infrastructure/typeorm/repositories/typeorm-organization.repository';
import { DELETED_ITEM_KINDS, parseDeletedItemKind } from '../../../domain/enums/deleted-item-kind.enum';
import { RestoreDeletedItem } from '../../../domain/services/deleted-item-restore';
import {
  MAX_DELETED_RETENTION_DAYS,
  MIN_DELETED_RETENTION_DAYS,
  UpdateDeletedItemsSettings,
} from '../../../domain/services/deleted-items-settings-update';
import { ListDeletedItemsQuery } from '../../../application/queries/list-deleted-items.query';
import { GetDeletedTicketQuery } from '../../../application/queries/get-deleted-ticket.query';
import { RestoreDeletedItemCommand } from '../../../application/commands/restore-deleted-item.command';
import { TypeOrmDeletedItemsRepository } from '../../typeorm/repositories/typeorm-deleted-items.repository';
import { TypeOrmDeletedItemsSettingsRepository } from '../../typeorm/repositories/typeorm-deleted-items-settings.repository';
import { nextDeletedItemsPurgeRun } from '../services/deleted-items-purge.scheduler';

const MAX_PAGE_SIZE = 100;

/** Deleted tickets, projects, departments, teams and organizations of every workspace: system admins only. */
@Controller('admin/deleted-items')
export class DeletedItemsController {
  constructor(
    @Inject() private readonly repository: TypeOrmDeletedItemsRepository,
    @Inject() private readonly settingsRepository: TypeOrmDeletedItemsSettingsRepository,
    @Inject() private readonly userRepository: TypeOrmUserRepository,
    @Inject() private readonly ticketRepository: TypeOrmTicketRepository,
    @Inject() private readonly commentRepository: TypeOrmCommentRepository,
    @Inject() private readonly attachmentRepository: TypeOrmAttachmentRepository,
    @Inject() private readonly organizationRepository: TypeOrmOrganizationRepository,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
    @Inject() private readonly idGenerator: UlidGenerator,
  ) {}

  private static requireAdmin(user: AuthUser): void {
    if (!user.isSystemAdmin) throw new AccessDeniedError('System admin required');
  }

  private static kind(value: unknown) {
    const kind = parseDeletedItemKind(value);
    if (!kind) throw new DomainValidationError(`Kind must be one of: ${DELETED_ITEM_KINDS.join(', ')}`);
    return kind;
  }

  @Get('settings')
  async getSettings(@CurrentUser() user: AuthUser) {
    DeletedItemsController.requireAdmin(user);
    const settings = await this.settingsRepository.find();
    return {
      retentionDays: settings?.retentionDays ?? null,
      minDays: MIN_DELETED_RETENTION_DAYS,
      maxDays: MAX_DELETED_RETENTION_DAYS,
      nextRunAt: nextDeletedItemsPurgeRun().toISOString(),
    };
  }

  @Put('settings')
  async updateSettings(@Body() body: { retentionDays?: number | null }, @CurrentUser() user: AuthUser) {
    DeletedItemsController.requireAdmin(user);
    const { before, after } = await new UpdateDeletedItemsSettings(this.settingsRepository, this.idGenerator)
      .execute({ retentionDays: body?.retentionDays ?? null });
    // Setting a retention erases data for good, so the change is a warning
    await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
      action: AuditAction.DELETED_ITEMS_RETENTION_UPDATED,
      entityType: 'system',
      entityId: 'deleted-items-retention',
      userId: user.userId,
      workspaceId: null,
      metadata: { before, after },
      category: AuditCategory.SYSTEM,
      level: after !== null && (before === null || after < before) ? AuditLevel.WARNING : AuditLevel.INFO,
      source: 'ui',
    });
    return this.getSettings(user);
  }

  @Get()
  list(
    @Query('kind') kind: string,
    @Query('workspaceId') workspaceId: string | undefined,
    @Query('search') search: string | undefined,
    @Query('page') page: string | undefined,
    @Query('limit') limit: string | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    DeletedItemsController.requireAdmin(user);
    return new ListDeletedItemsQuery(this.repository, new SummarizeUsers(this.userRepository)).execute({
      kind: DeletedItemsController.kind(kind),
      workspaceId: workspaceId || undefined,
      search: search || undefined,
      page: Math.max(1, parseInt(page ?? '1', 10) || 1),
      limit: Math.min(MAX_PAGE_SIZE, Math.max(1, parseInt(limit ?? '25', 10) || 25)),
    });
  }

  @Get('ticket/:id')
  getTicket(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    DeletedItemsController.requireAdmin(user);
    return new GetDeletedTicketQuery(
      this.repository,
      this.ticketRepository,
      this.commentRepository,
      this.attachmentRepository,
      new SummarizeUsers(this.userRepository),
    ).execute({ ticketId: id });
  }

  @Post(':kind/:id/restore')
  restore(@Param('kind') kind: string, @Param('id') id: string, @CurrentUser() user: AuthUser) {
    DeletedItemsController.requireAdmin(user);
    const command = new RestoreDeletedItemCommand(
      new RestoreDeletedItem(this.repository, this.organizationRepository),
      new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository),
    );
    return command.execute({ kind: DeletedItemsController.kind(kind), id, userId: user.userId });
  }
}
