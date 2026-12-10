import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import { CurrentUser } from '../../../../shared/nest/decorators/current-user.decorator';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { EntityNotFoundError } from '../../../../shared/domain/errors';
import { ListAuditLogQuery } from '../../../application/queries/list-audit-log.query';
import { LookupAuditActorsQuery } from '../../../application/queries/lookup-audit-actors.query';
import { PeopleLookupRequestDto } from '../../../../workspace/infrastructure/nest/dto/people-lookup.request';
import { EnsureWorkspacePermission } from '../../../../workspace/domain/services/workspace-ensure-permission';
import { TypeOrmAuditLogRepository } from '../../typeorm/repositories/typeorm-audit-log.repository';
import { TypeOrmWorkspaceRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace.repository';
import { TypeOrmWorkspaceMemberRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace-member.repository';
import { AuditLogFilterDto } from '../dto/audit-log-filter.dto';

@Controller('workspaces/:slug/audit-log')
export class AuditLogController {
  constructor(
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
    @Inject() private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    @Inject() private readonly memberRepository: TypeOrmWorkspaceMemberRepository,
  ) {}

  @Get()
  async list(
    @Param('slug') slug: string,
    @Query() filters: AuditLogFilterDto,
    @CurrentUser() user: AuthUser,
  ) {
    const workspace = await this.resolveWorkspace(slug);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const query = new ListAuditLogQuery(this.auditLogRepository, ensurePermission, this.auditLogRepository);
    return query.execute({
      workspaceId: workspace.getId(),
      userId: user.userId,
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
  }

  /** Who acted in the workspace matching what was typed, also those who left: for the person filter. */
  @Get('actors')
  async actors(
    @Param('slug') slug: string,
    @Query() query: PeopleLookupRequestDto,
    @CurrentUser() user: AuthUser,
  ) {
    const workspace = await this.resolveWorkspace(slug);
    return new LookupAuditActorsQuery(this.auditLogRepository, new EnsureWorkspacePermission(this.memberRepository)).execute({
      workspaceId: workspace.getId(),
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
      search: query.q ?? '',
      limit: query.limit,
    });
  }

  private async resolveWorkspace(slug: string) {
    const workspace = await this.workspaceRepository.findBySlug(slug);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');
    return workspace;
  }
}
