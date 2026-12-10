import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import { CurrentUser } from '../../../../shared/nest/decorators/current-user.decorator';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { AccessDeniedError } from '../../../../shared/domain/errors';
import { TypeOrmWorkspaceRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace.repository';
import { TypeOrmWorkspaceMemberRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace-member.repository';
import { EnsureWorkspacePermission } from '../../../../workspace/domain/services/workspace-ensure-permission';
import { TypeOrmAiUsageRecordRepository } from '../../typeorm/repositories/typeorm-ai-usage-record.repository';
import { SummarizeAiUsage } from '../../../domain/services/ai-usage-summarize';
import { GetSystemAiUsageQuery } from '../../../application/queries/get-system-ai-usage.query';
import { GetWorkspaceAiUsageQuery } from '../../../application/queries/get-workspace-ai-usage.query';
import { SystemAiUsageRequest, WorkspaceAiUsageRequest } from '../dto/ai-usage.request';

/** How much AI was used: the installation's view (with cost) and each workspace's (tokens only). */
@Controller()
export class AiUsageController {
  constructor(
    @Inject() private readonly recordRepository: TypeOrmAiUsageRecordRepository,
    @Inject() private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    @Inject() private readonly memberRepository: TypeOrmWorkspaceMemberRepository,
  ) {}

  @Get('system/ai-usage')
  system(@Query() query: SystemAiUsageRequest, @CurrentUser() user: AuthUser) {
    if (!user.isSystemAdmin) throw new AccessDeniedError('System admin required');
    return new GetSystemAiUsageQuery(new SummarizeAiUsage(this.recordRepository)).execute({
      month: query.month,
      groupBy: query.groupBy,
      workspaceId: query.workspaceId,
      feature: query.feature,
      model: query.model,
      search: query.q,
      sortBy: query.sort,
      sortOrder: query.order,
      page: query.page,
      limit: query.limit,
    });
  }

  @Get('workspaces/:slug/ai-usage')
  workspace(@Param('slug') slug: string, @Query() query: WorkspaceAiUsageRequest, @CurrentUser() user: AuthUser) {
    const q = new GetWorkspaceAiUsageQuery(this.workspaceRepository, new EnsureWorkspacePermission(this.memberRepository), new SummarizeAiUsage(this.recordRepository));
    return q.execute({
      workspaceSlug: slug,
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
      month: query.month,
      search: query.q,
      sortBy: query.sort,
      sortOrder: query.order,
      page: query.page,
      limit: query.limit,
    });
  }
}
