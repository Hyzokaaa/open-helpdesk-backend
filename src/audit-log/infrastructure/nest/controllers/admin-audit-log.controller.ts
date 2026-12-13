import { Controller, Get, Inject, Query } from '@nestjs/common';
import { CurrentUser } from '../../../../shared/nest/decorators/current-user.decorator';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { ListAllAuditLogQuery } from '../../../application/queries/list-all-audit-log.query';
import { TypeOrmAuditLogRepository } from '../../typeorm/repositories/typeorm-audit-log.repository';
import { TypeOrmUserRepository } from '../../../../user/infrastructure/typeorm/repositories/typeorm-user.repository';
import { TypeOrmWorkspaceRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace.repository';
import { AuditLogFilterDto } from '../dto/audit-log-filter.dto';

@Controller('admin/audit-log')
export class AdminAuditLogController {
  constructor(
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
    @Inject() private readonly userRepository: TypeOrmUserRepository,
    @Inject() private readonly workspaceRepository: TypeOrmWorkspaceRepository,
  ) {}

  @Get()
  async list(
    @Query() filters: AuditLogFilterDto,
    @CurrentUser() user: AuthUser,
  ) {
    const query = new ListAllAuditLogQuery(this.auditLogRepository);
    const result = await query.execute({
      isSystemAdmin: user.isSystemAdmin,
      filters: {
        actions: filters.actions,
        entityTypes: filters.entityTypes,
        entityId: filters.entityId,
        categories: filters.categories,
        levels: filters.levels,
        sources: filters.sources,
        userIds: filters.userIds,
        search: filters.search,
        dateFrom: filters.dateFrom,
        dateTo: filters.dateTo,
        sortOrder: filters.sortOrder,
      },
      page: filters.page,
      limit: filters.limit,
    });

    const userIds = [...new Set(result.items.map((i) => i.userId).filter(Boolean))] as string[];
    const users = userIds.length > 0 ? await this.userRepository.findByIds(userIds) : [];
    const userMap = new Map(users.map((u) => [u.getId(), `${u.firstName} ${u.lastName}`.trim() || u.email]));

    // Each entry's workspace by slug, so the log can link to what it names inside it
    const workspaceIds = [...new Set(result.items.map((i) => i.workspaceId).filter(Boolean))] as string[];
    const slugs = await this.workspaceRepository.findSlugsByIds(workspaceIds);

    return {
      ...result,
      items: result.items.map((item) => ({
        ...item,
        userName: item.userId ? userMap.get(item.userId) ?? null : null,
        workspaceSlug: item.workspaceId ? slugs.get(item.workspaceId) ?? null : null,
      })),
    };
  }
}
