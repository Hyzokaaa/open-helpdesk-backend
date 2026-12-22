import { NestEventPublisher } from '../../../../shared/infrastructure/nest-event-publisher';
import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { CurrentUser } from '../../../../shared/nest/decorators/current-user.decorator';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { EntityNotFoundError } from '../../../../shared/domain/errors';
import { TypeOrmAuditLogRepository } from '../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { CreateAuditLogEntry } from '../../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../../audit-log/domain/enums/audit-level.enum';
import { CreateTeam } from '../../../domain/services/team-create';
import { UpdateTeam } from '../../../domain/services/team-update';
import { DeleteTeam } from '../../../domain/services/team-delete';
import { AddTeamMember } from '../../../domain/services/team-member-add';
import { RemoveTeamMember } from '../../../domain/services/team-member-remove';
import { SetTeamMembers } from '../../../domain/services/team-members-set';
import { SetTeamMembersCommand } from '../../../application/commands/set-team-members.command';
import { SetTeamMembersRequest } from '../dto/set-team-members.request';
import { CreateTeamCommand } from '../../../application/commands/create-team.command';
import { UpdateTeamCommand } from '../../../application/commands/update-team.command';
import { DeleteTeamCommand } from '../../../application/commands/delete-team.command';
import { AddTeamMemberCommand } from '../../../application/commands/add-team-member.command';
import { RemoveTeamMemberCommand } from '../../../application/commands/remove-team-member.command';
import { ListTeamsQuery } from '../../../application/queries/list-teams.query';
import { GetTeamQuery } from '../../../application/queries/get-team.query';
import { TypeOrmTeamRepository } from '../../typeorm/repositories/typeorm-team.repository';
import { TypeOrmTeamMemberRepository } from '../../typeorm/repositories/typeorm-team-member.repository';
import { TypeOrmWorkspaceRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace.repository';
import { TypeOrmWorkspaceMemberRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace-member.repository';
import { STORAGE_SERVICE } from '../../../../shared/shared.module';
import { StorageService } from '../../../../shared/domain/storage-service';
import { SummarizeUsersWithPhoto } from '../../../../user/domain/services/user-summarize-with-photo';
import { TypeOrmUserRepository } from '../../../../user/infrastructure/typeorm/repositories/typeorm-user.repository';
import { EnsureWorkspacePermission } from '../../../../workspace/domain/services/workspace-ensure-permission';
import { CreateTeamRequest } from '../dto/create-team.request';
import { UpdateTeamRequest } from '../dto/update-team.request';
import { AddTeamMemberRequest } from '../dto/add-team-member.request';

@Controller('workspaces/:slug/teams')
export class TeamController {
  constructor(
    @Inject() private readonly teamRepository: TypeOrmTeamRepository,
    @Inject() private readonly teamMemberRepository: TypeOrmTeamMemberRepository,
    @Inject() private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    @Inject() private readonly memberRepository: TypeOrmWorkspaceMemberRepository,
    @Inject() private readonly userRepository: TypeOrmUserRepository,
    @Inject() private readonly idGenerator: UlidGenerator,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    @Inject() private readonly eventPublisher: NestEventPublisher,
  ) {}

  @Post()
  async create(
    @Param('slug') slug: string,
    @Body() body: CreateTeamRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const service = new CreateTeam(this.idGenerator, this.teamRepository);
    const command = new CreateTeamCommand(service, ensurePermission, this.setMembersService());
    const result = await command.execute({
      name: body.name,
      description: body.description ?? null,
      memberUserIds: body.memberUserIds,
      workspaceId,
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
    });

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.TEAM_CREATED,
      entityType: 'team',
      entityId: result.id,
      userId: user.userId,
      workspaceId,
      metadata: { name: body.name, description: body.description },
      category: AuditCategory.CONFIG,
      level: AuditLevel.INFO,
      source: 'ui',
    });
    await this.auditMemberChanges(result.id, { added: result.memberUserIds, removed: [] }, user.userId, workspaceId);

    return result;
  }

  @Get()
  async list(
    @Param('slug') slug: string,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const query = new ListTeamsQuery(this.teamRepository, this.teamMemberRepository, ensurePermission, {
      summarize: new SummarizeUsersWithPhoto(this.userRepository, this.storage),
      workspaceMembers: this.memberRepository,
    });
    return query.execute({ workspaceId, userId: user.userId, isSystemAdmin: user.isSystemAdmin });
  }

  @Get(':id')
  async get(
    @Param('slug') slug: string,
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const query = new GetTeamQuery(this.teamRepository, this.teamMemberRepository, this.userRepository, ensurePermission);
    return query.execute({ teamId: id, workspaceId, userId: user.userId, isSystemAdmin: user.isSystemAdmin });
  }

  @Patch(':id')
  async update(
    @Param('slug') slug: string,
    @Param('id') id: string,
    @Body() body: UpdateTeamRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const existing = await this.teamRepository.findById(id);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const service = new UpdateTeam(this.teamRepository);
    const command = new UpdateTeamCommand(service, ensurePermission);
    const result = await command.execute({
      id,
      name: body.name,
      description: body.description,
      workspaceId,
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
    });

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.TEAM_UPDATED,
      entityType: 'team',
      entityId: id,
      userId: user.userId,
      workspaceId,
      metadata: { name: result.name, previousName: existing?.name },
      category: AuditCategory.CONFIG,
      level: AuditLevel.INFO,
      source: 'ui',
    });

    return result;
  }

  @Delete(':id')
  async remove(
    @Param('slug') slug: string,
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const existing = await this.teamRepository.findById(id);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const service = new DeleteTeam(this.teamRepository);
    const command = new DeleteTeamCommand(service, ensurePermission);
    await command.execute({ id, workspaceId, userId: user.userId, isSystemAdmin: user.isSystemAdmin });

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.TEAM_DELETED,
      entityType: 'team',
      entityId: id,
      userId: user.userId,
      workspaceId,
      metadata: { name: existing?.name },
      category: AuditCategory.CONFIG,
      level: AuditLevel.INFO,
      source: 'ui',
    });

    // It leaves its tickets: those left with nobody go back to the queue (in the ticket module)
    this.eventPublisher.emit('team.deleted', { teamId: id, workspaceId, deletedById: user.userId });
  }

  @Post(':id/members')
  async addMember(
    @Param('slug') slug: string,
    @Param('id') id: string,
    @Body() body: AddTeamMemberRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const service = new AddTeamMember(this.idGenerator, this.teamMemberRepository, this.teamRepository, this.memberRepository);
    const command = new AddTeamMemberCommand(service, ensurePermission);
    const result = await command.execute({
      teamId: id,
      userId: body.userId,
      workspaceId,
      currentUserId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
    });

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.TEAM_MEMBER_ADDED,
      entityType: 'team',
      entityId: id,
      userId: user.userId,
      workspaceId,
      metadata: { memberUserId: body.userId, ...(await this.memberAuditLabels(id, body.userId, workspaceId)) },
      category: AuditCategory.CONFIG,
      level: AuditLevel.INFO,
      source: 'ui',
    });

    return result;
  }

  /** Replaces the team's agents with the list sent; each one added or taken out is audited. */
  @Put(':id/members')
  async setMembers(
    @Param('slug') slug: string,
    @Param('id') id: string,
    @Body() body: SetTeamMembersRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const command = new SetTeamMembersCommand(this.setMembersService(), ensurePermission);
    const change = await command.execute({
      teamId: id,
      userIds: body.userIds,
      workspaceId,
      currentUserId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
    });
    await this.auditMemberChanges(id, change, user.userId, workspaceId);
    return change;
  }

  @Delete(':id/members/:userId')
  async removeMember(
    @Param('slug') slug: string,
    @Param('id') id: string,
    @Param('userId') userId: string,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const service = new RemoveTeamMember(this.teamMemberRepository, this.teamRepository);
    const command = new RemoveTeamMemberCommand(service, ensurePermission);
    await command.execute({
      teamId: id,
      userId,
      workspaceId,
      currentUserId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
    });

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.TEAM_MEMBER_REMOVED,
      entityType: 'team',
      entityId: id,
      userId: user.userId,
      workspaceId,
      metadata: { memberUserId: userId, ...(await this.memberAuditLabels(id, userId, workspaceId)) },
      category: AuditCategory.CONFIG,
      level: AuditLevel.INFO,
      source: 'ui',
    });

    return { removed: true };
  }

  private setMembersService(): SetTeamMembers {
    return new SetTeamMembers(this.idGenerator, this.teamMemberRepository, this.teamRepository, this.memberRepository);
  }

  /** One entry per agent added or taken out, as when they are changed one at a time. */
  private async auditMemberChanges(teamId: string, change: { added: string[]; removed: string[] }, userId: string, workspaceId: string) {
    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    const entries = [
      ...change.added.map((id) => [AuditAction.TEAM_MEMBER_ADDED, id] as const),
      ...change.removed.map((id) => [AuditAction.TEAM_MEMBER_REMOVED, id] as const),
    ];
    for (const [action, memberUserId] of entries) {
      await auditLog.execute({
        action,
        entityType: 'team',
        entityId: teamId,
        userId,
        workspaceId,
        metadata: { memberUserId, ...(await this.memberAuditLabels(teamId, memberUserId, workspaceId)) },
        category: AuditCategory.CONFIG,
        level: AuditLevel.INFO,
        source: 'ui',
      });
    }
  }

  /** The team and member by name, so a member change reads in the audit log without lookups. */
  private async memberAuditLabels(teamId: string, userId: string, workspaceId: string) {
    const [team, member] = await Promise.all([
      this.teamRepository.findById(teamId),
      this.userRepository.findById(userId),
    ]);
    return {
      name: team && team.workspaceId === workspaceId ? team.name : undefined,
      target: member ? `${member.firstName} ${member.lastName} (${member.email})` : undefined,
    };
  }

  private async resolveWorkspaceId(slug: string): Promise<string> {
    const workspace = await this.workspaceRepository.findBySlug(slug);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');
    return workspace.getId();
  }
}
