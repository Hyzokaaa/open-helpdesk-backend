import {
  Controller,
  Get,
  Inject,
  Param,
  Query,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CurrentUser } from '../../../../shared/nest/decorators/current-user.decorator';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { EntityNotFoundError } from '../../../../shared/domain/errors';
import { StorageService } from '../../../../shared/domain/storage-service';
import { STORAGE_SERVICE } from '../../../../shared/shared.module';
import { TypeOrmWorkspaceRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace.repository';
import { TypeOrmWorkspaceMemberRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace-member.repository';
import { TypeOrmUserRepository } from '../../../../user/infrastructure/typeorm/repositories/typeorm-user.repository';
import { EnsureWorkspacePermission } from '../../../../workspace/domain/services/workspace-ensure-permission';
import { GetWorkspaceReportQuery } from '../../../application/queries/get-workspace-report.query';
import { GetWorkspaceReportOverviewQuery } from '../../../application/queries/get-workspace-report-overview.query';
import { GetUserStatsQuery } from '../../../application/queries/get-user-stats.query';
import { GetTeamStatsQuery } from '../../../application/queries/get-team-stats.query';
import { TypeOrmTeamRepository } from '../../../../team/infrastructure/typeorm/repositories/typeorm-team.repository';
import { TypeOrmTeamMemberRepository } from '../../../../team/infrastructure/typeorm/repositories/typeorm-team-member.repository';
import { ReportFilterDto } from '../dto/report-filter.dto';

@Controller('workspaces/:slug')
export class ReportController {
  constructor(
    @Inject() private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    @Inject() private readonly memberRepository: TypeOrmWorkspaceMemberRepository,
    @Inject() private readonly userRepository: TypeOrmUserRepository,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    private readonly dataSource: DataSource,
    @Inject() private readonly teamRepository: TypeOrmTeamRepository,
    @Inject() private readonly teamMemberRepository: TypeOrmTeamMemberRepository,
  ) {}

  @Get('reports/overview')
  async getReportOverview(
    @Param('slug') slug: string,
    @Query() filters: ReportFilterDto,
    @CurrentUser() user: AuthUser,
  ) {
    const workspace = await this.workspaceRepository.findBySlug(slug);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');

    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const query = new GetWorkspaceReportOverviewQuery(this.dataSource, ensurePermission);
    return query.execute({
      workspaceId: workspace.getId(),
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
      dateFrom: filters.dateFrom ? new Date(filters.dateFrom) : null,
      dateTo: filters.dateTo ? new Date(filters.dateTo) : null,
    });
  }

  @Get('reports')
  async getReport(
    @Param('slug') slug: string,
    @Query() filters: ReportFilterDto,
    @CurrentUser() user: AuthUser,
  ) {
    const workspace = await this.workspaceRepository.findBySlug(slug);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');

    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const query = new GetWorkspaceReportQuery(this.dataSource, ensurePermission, this.workspaceRepository);
    return query.execute({
      workspaceId: workspace.getId(),
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
      dateFrom: filters.dateFrom ? new Date(filters.dateFrom) : null,
      dateTo: filters.dateTo ? new Date(filters.dateTo) : null,
    });
  }

  @Get('stats/me')
  async getMyStats(
    @Param('slug') slug: string,
    @Query() filters: ReportFilterDto,
    @CurrentUser() user: AuthUser,
  ) {
    const workspace = await this.workspaceRepository.findBySlug(slug);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');

    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const query = new GetUserStatsQuery(this.dataSource, ensurePermission, this.userRepository, this.memberRepository, this.storage);
    return query.execute({
      workspaceId: workspace.getId(),
      requesterId: user.userId,
      targetUserId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
      dateFrom: filters.dateFrom ? new Date(filters.dateFrom) : null,
      dateTo: filters.dateTo ? new Date(filters.dateTo) : null,
      dateField: filters.dateField ?? 'received',
    });
  }

  /** A team's statistics: the tickets assigned to it. For whoever sees reports and its own agents. */
  @Get('team-stats/:teamId')
  async getTeamStats(
    @Param('slug') slug: string,
    @Param('teamId') teamId: string,
    @Query() filters: ReportFilterDto,
    @CurrentUser() user: AuthUser,
  ) {
    const workspace = await this.workspaceRepository.findBySlug(slug);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');
    const query = new GetTeamStatsQuery(this.dataSource, new EnsureWorkspacePermission(this.memberRepository), this.teamRepository, this.teamMemberRepository);
    return query.execute({
      workspaceId: workspace.getId(),
      requesterId: user.userId,
      teamId,
      isSystemAdmin: user.isSystemAdmin,
      dateFrom: filters.dateFrom ? new Date(filters.dateFrom) : null,
      dateTo: filters.dateTo ? new Date(filters.dateTo) : null,
    });
  }

  @Get('stats/:userId')
  async getUserStats(
    @Param('slug') slug: string,
    @Param('userId') userId: string,
    @Query() filters: ReportFilterDto,
    @CurrentUser() user: AuthUser,
  ) {
    const workspace = await this.workspaceRepository.findBySlug(slug);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');

    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const query = new GetUserStatsQuery(this.dataSource, ensurePermission, this.userRepository, this.memberRepository, this.storage);
    return query.execute({
      workspaceId: workspace.getId(),
      requesterId: user.userId,
      targetUserId: userId,
      isSystemAdmin: user.isSystemAdmin,
      dateFrom: filters.dateFrom ? new Date(filters.dateFrom) : null,
      dateTo: filters.dateTo ? new Date(filters.dateTo) : null,
      dateField: filters.dateField ?? 'received',
    });
  }
}
