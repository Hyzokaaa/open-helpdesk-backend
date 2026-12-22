import { TicketAssignee } from '../../../../ticket/domain/ticket-assignees';
import { EnsureTicketAssignees } from '../../../../ticket/domain/services/ticket-ensure-assignees';
import { EnsureTicketAssignee } from '../../../../ticket/domain/services/ticket-ensure-assignee';
import { ResolveAssigneePeople } from '../../../../ticket/domain/services/ticket-assignee-people-resolve';
import { DescribeTicketAssignees } from '../../../../ticket/domain/services/ticket-assignees-describe';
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
import { CreateDepartment } from '../../../domain/services/department-create';
import { UpdateDepartment } from '../../../domain/services/department-update';
import { DeleteDepartment } from '../../../domain/services/department-delete';
import { AddDepartmentMember } from '../../../domain/services/department-member-add';
import { RemoveDepartmentMember } from '../../../domain/services/department-member-remove';
import { SetDepartmentMembers } from '../../../domain/services/department-members-set';
import { SetDepartmentMembersCommand } from '../../../application/commands/set-department-members.command';
import { SetDepartmentMembersRequest } from '../dto/set-department-members.request';
import { CreateDepartmentCommand } from '../../../application/commands/create-department.command';
import { UpdateDepartmentCommand } from '../../../application/commands/update-department.command';
import { DeleteDepartmentCommand } from '../../../application/commands/delete-department.command';
import { AddDepartmentMemberCommand } from '../../../application/commands/add-department-member.command';
import { RemoveDepartmentMemberCommand } from '../../../application/commands/remove-department-member.command';
import { ListDepartmentsQuery } from '../../../application/queries/list-departments.query';
import { GetDepartmentQuery } from '../../../application/queries/get-department.query';
import { TypeOrmDepartmentRepository } from '../../typeorm/repositories/typeorm-department.repository';
import { TypeOrmDepartmentMemberRepository } from '../../typeorm/repositories/typeorm-department-member.repository';
import { TypeOrmWorkspaceRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace.repository';
import { TypeOrmWorkspaceMemberRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace-member.repository';
import { STORAGE_SERVICE } from '../../../../shared/shared.module';
import { StorageService } from '../../../../shared/domain/storage-service';
import { SummarizeUsersWithPhoto } from '../../../../user/domain/services/user-summarize-with-photo';
import { TypeOrmUserRepository } from '../../../../user/infrastructure/typeorm/repositories/typeorm-user.repository';
import { EnsureWorkspacePermission } from '../../../../workspace/domain/services/workspace-ensure-permission';
import { CreateDepartmentRequest } from '../dto/create-department.request';
import { SetDepartmentTeams } from '../../../domain/services/department-teams-set';
import { SetTeamDepartments } from '../../../domain/services/department-teams-of-team-set';
import { SetTeamDepartmentsCommand } from '../../../application/commands/set-team-departments.command';
import { SetTeamDepartmentsRequest } from '../dto/set-team-departments.request';
import { TypeOrmDepartmentTeamRepository } from '../../typeorm/repositories/typeorm-department-team.repository';
import { TypeOrmTeamRepository } from '../../../../team/infrastructure/typeorm/repositories/typeorm-team.repository';
import { TypeOrmTeamMemberRepository } from '../../../../team/infrastructure/typeorm/repositories/typeorm-team-member.repository';
import { UpdateDepartmentRequest } from '../dto/update-department.request';
import { AddDepartmentMemberRequest } from '../dto/add-department-member.request';

@Controller('workspaces/:slug/departments')
export class DepartmentController {
  constructor(
    @Inject() private readonly departmentRepository: TypeOrmDepartmentRepository,
    @Inject() private readonly departmentMemberRepository: TypeOrmDepartmentMemberRepository,
    @Inject() private readonly departmentTeamRepository: TypeOrmDepartmentTeamRepository,
    @Inject() private readonly teamRepository: TypeOrmTeamRepository,
    @Inject() private readonly teamMemberRepository: TypeOrmTeamMemberRepository,
    @Inject() private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    @Inject() private readonly memberRepository: TypeOrmWorkspaceMemberRepository,
    @Inject() private readonly userRepository: TypeOrmUserRepository,
    @Inject() private readonly idGenerator: UlidGenerator,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
  ) {}

  @Post()
  async create(
    @Param('slug') slug: string,
    @Body() body: CreateDepartmentRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const service = new CreateDepartment(this.idGenerator, this.departmentRepository, this.ensureAssignees());
    const command = new CreateDepartmentCommand(service, ensurePermission, this.setMembersService(), this.setTeamsService());
    const result = await command.execute({
      name: body.name,
      description: body.description ?? null,
      memberUserIds: body.memberUserIds,
      memberTeamIds: body.memberTeamIds,
      newTicketAssignees: body.newTicketAssignees,
      workspaceId,
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
    });

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.DEPARTMENT_CREATED,
      entityType: 'department',
      entityId: result.id,
      userId: user.userId,
      workspaceId,
      metadata: {
        name: body.name,
        description: body.description,
        ...(result.newTicketAssignees.length > 0 && { after: { newTickets: await this.describeAssignees(result.newTicketAssignees) } }),
      },
      category: AuditCategory.CONFIG,
      level: AuditLevel.INFO,
      source: 'ui',
    });
    await this.auditMemberChanges(result.id, { added: result.memberUserIds, removed: [] }, user.userId, workspaceId);
    await this.auditTeamChanges(result.id, { added: result.memberTeamIds, removed: [] }, user.userId, workspaceId);

    return result;
  }

  @Get()
  async list(
    @Param('slug') slug: string,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const query = new ListDepartmentsQuery(this.departmentRepository, this.departmentMemberRepository, ensurePermission, {
      summarize: new SummarizeUsersWithPhoto(this.userRepository, this.storage),
      workspaceMembers: this.memberRepository,
    }, { links: this.departmentTeamRepository, teams: this.teamRepository, teamMembers: this.teamMemberRepository });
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
    const query = new GetDepartmentQuery(this.departmentRepository, this.departmentMemberRepository, this.userRepository, ensurePermission, { links: this.departmentTeamRepository, teams: this.teamRepository });
    return query.execute({ departmentId: id, workspaceId, userId: user.userId, isSystemAdmin: user.isSystemAdmin });
  }

  @Patch(':id')
  async update(
    @Param('slug') slug: string,
    @Param('id') id: string,
    @Body() body: UpdateDepartmentRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const existing = await this.departmentRepository.findById(id);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const service = new UpdateDepartment(this.departmentRepository, this.ensureAssignees());
    const command = new UpdateDepartmentCommand(service, ensurePermission);
    const result = await command.execute({
      id,
      name: body.name,
      description: body.description,
      newTicketAssignees: body.newTicketAssignees,
      workspaceId,
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
    });

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.DEPARTMENT_UPDATED,
      entityType: 'department',
      entityId: id,
      userId: user.userId,
      workspaceId,
      metadata: {
        name: result.name,
        previousName: existing?.name,
        ...(body.newTicketAssignees !== undefined && {
          before: { newTickets: await this.describeAssignees(existing?.newTicketAssignees ?? []) },
          after: { newTickets: await this.describeAssignees(result.newTicketAssignees) },
        }),
      },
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
    const existing = await this.departmentRepository.findById(id);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const service = new DeleteDepartment(this.departmentRepository);
    const command = new DeleteDepartmentCommand(service, ensurePermission);
    await command.execute({ id, workspaceId, userId: user.userId, isSystemAdmin: user.isSystemAdmin });

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.DEPARTMENT_DELETED,
      entityType: 'department',
      entityId: id,
      userId: user.userId,
      workspaceId,
      metadata: { name: existing?.name },
      category: AuditCategory.CONFIG,
      level: AuditLevel.INFO,
      source: 'ui',
    });
  }

  @Post(':id/members')
  async addMember(
    @Param('slug') slug: string,
    @Param('id') id: string,
    @Body() body: AddDepartmentMemberRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const service = new AddDepartmentMember(this.idGenerator, this.departmentMemberRepository, this.departmentRepository, this.memberRepository);
    const command = new AddDepartmentMemberCommand(service, ensurePermission);
    const result = await command.execute({
      departmentId: id,
      userId: body.userId,
      workspaceId,
      currentUserId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
    });

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.DEPARTMENT_MEMBER_ADDED,
      entityType: 'department',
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

  /** Replaces the department's agents, and its teams when sent, with the lists; each one added or taken out is audited. */
  @Put(':id/members')
  async setMembers(
    @Param('slug') slug: string,
    @Param('id') id: string,
    @Body() body: SetDepartmentMembersRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const command = new SetDepartmentMembersCommand(this.setMembersService(), ensurePermission, this.setTeamsService());
    const change = await command.execute({
      departmentId: id,
      userIds: body.userIds,
      teamIds: body.teamIds,
      workspaceId,
      currentUserId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
    });
    await this.auditMemberChanges(id, change, user.userId, workspaceId);
    await this.auditTeamChanges(id, change.teams, user.userId, workspaceId);
    return change;
  }

  /** The departments a team is in, set from the team's page; each one it enters or leaves is audited on the department. */
  @Put('of-team/:teamId')
  async setTeamDepartments(
    @Param('slug') slug: string,
    @Param('teamId') teamId: string,
    @Body() body: SetTeamDepartmentsRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const service = new SetTeamDepartments(this.idGenerator, this.departmentTeamRepository, this.departmentRepository, this.teamRepository);
    const change = await new SetTeamDepartmentsCommand(service, new EnsureWorkspacePermission(this.memberRepository)).execute({
      teamId, departmentIds: body.departmentIds, workspaceId, currentUserId: user.userId, isSystemAdmin: user.isSystemAdmin,
    });
    for (const departmentId of change.added) await this.auditTeamChanges(departmentId, { added: [teamId], removed: [] }, user.userId, workspaceId);
    for (const departmentId of change.removed) await this.auditTeamChanges(departmentId, { added: [], removed: [teamId] }, user.userId, workspaceId);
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
    const service = new RemoveDepartmentMember(this.departmentMemberRepository, this.departmentRepository);
    const command = new RemoveDepartmentMemberCommand(service, ensurePermission);
    await command.execute({
      departmentId: id,
      userId,
      workspaceId,
      currentUserId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
    });

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.DEPARTMENT_MEMBER_REMOVED,
      entityType: 'department',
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

  /** Who a department's new tickets may go to: whoever a ticket can be assigned to. */
  private ensureAssignees(): EnsureTicketAssignees {
    return new EnsureTicketAssignees(new EnsureTicketAssignee(this.memberRepository), this.teamRepository, new ResolveAssigneePeople(this.teamMemberRepository, this.memberRepository));
  }

  private describeAssignees(assignees: TicketAssignee[]): Promise<string | null> {
    return new DescribeTicketAssignees(this.userRepository, this.teamRepository).execute(assignees);
  }

  private setMembersService(): SetDepartmentMembers {
    return new SetDepartmentMembers(this.idGenerator, this.departmentMemberRepository, this.departmentRepository, this.memberRepository);
  }

  private setTeamsService(): SetDepartmentTeams {
    return new SetDepartmentTeams(this.idGenerator, this.departmentTeamRepository, this.departmentRepository, this.teamRepository);
  }

  /** One entry per team added or taken out, named, so it reads in the audit log without lookups. */
  private async auditTeamChanges(departmentId: string, change: { added: string[]; removed: string[] }, userId: string, workspaceId: string) {
    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    const department = await this.departmentRepository.findById(departmentId);
    const entries = [
      ...change.added.map((id) => [AuditAction.DEPARTMENT_TEAM_ADDED, id] as const),
      ...change.removed.map((id) => [AuditAction.DEPARTMENT_TEAM_REMOVED, id] as const),
    ];
    for (const [action, teamId] of entries) {
      const team = await this.teamRepository.findById(teamId);
      await auditLog.execute({
        action,
        entityType: 'department',
        entityId: departmentId,
        userId,
        workspaceId,
        metadata: { teamId, name: department?.name, target: team?.name },
        category: AuditCategory.CONFIG,
        level: AuditLevel.INFO,
        source: 'ui',
      });
    }
  }

  /** One entry per agent added or taken out, as when they are changed one at a time. */
  private async auditMemberChanges(departmentId: string, change: { added: string[]; removed: string[] }, userId: string, workspaceId: string) {
    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    const entries = [
      ...change.added.map((id) => [AuditAction.DEPARTMENT_MEMBER_ADDED, id] as const),
      ...change.removed.map((id) => [AuditAction.DEPARTMENT_MEMBER_REMOVED, id] as const),
    ];
    for (const [action, memberUserId] of entries) {
      await auditLog.execute({
        action,
        entityType: 'department',
        entityId: departmentId,
        userId,
        workspaceId,
        metadata: { memberUserId, ...(await this.memberAuditLabels(departmentId, memberUserId, workspaceId)) },
        category: AuditCategory.CONFIG,
        level: AuditLevel.INFO,
        source: 'ui',
      });
    }
  }

  /** The department and member by name, so a member change reads in the audit log without lookups. */
  private async memberAuditLabels(departmentId: string, userId: string, workspaceId: string) {
    const [department, member] = await Promise.all([
      this.departmentRepository.findById(departmentId),
      this.userRepository.findById(userId),
    ]);
    return {
      name: department && department.workspaceId === workspaceId ? department.name : undefined,
      target: member ? `${member.firstName} ${member.lastName} (${member.email})` : undefined,
    };
  }

  private async resolveWorkspaceId(slug: string): Promise<string> {
    const workspace = await this.workspaceRepository.findBySlug(slug);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');
    return workspace.getId();
  }
}
