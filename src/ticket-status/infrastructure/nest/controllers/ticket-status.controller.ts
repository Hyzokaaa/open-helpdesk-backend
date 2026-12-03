import { Body, Controller, Delete, Get, Inject, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { CurrentUser } from '../../../../shared/nest/decorators/current-user.decorator';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { EntityNotFoundError } from '../../../../shared/domain/errors';
import { EnsureWorkspacePermission } from '../../../../workspace/domain/services/workspace-ensure-permission';
import { TypeOrmWorkspaceRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace.repository';
import { TypeOrmWorkspaceMemberRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace-member.repository';
import { TypeOrmAuditLogRepository } from '../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { CreateAuditLogEntry } from '../../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../../audit-log/domain/enums/audit-level.enum';
import { TypeOrmWorkspaceTicketStatusRepository } from '../../typeorm/repositories/typeorm-workspace-ticket-status.repository';
import { WorkspaceTicketStatus } from '../../../domain/entities/workspace-ticket-status';
import { TicketStatusCatalog } from '../../../domain/ticket-status-catalog';
import { isManageableBehaviour } from '../../../domain/ticket-status-rules';
import { CreateTicketStatus } from '../../../domain/services/ticket-status-create';
import { UpdateTicketStatus } from '../../../domain/services/ticket-status-update';
import { ReorderTicketStatuses } from '../../../domain/services/ticket-status-reorder';
import { DeactivateTicketStatus } from '../../../domain/services/ticket-status-deactivate';
import { ActivateTicketStatus } from '../../../domain/services/ticket-status-activate';
import { DeleteTicketStatus } from '../../../domain/services/ticket-status-delete';
import { CreateTicketStatusCommand } from '../../../application/commands/create-ticket-status.command';
import { UpdateTicketStatusCommand } from '../../../application/commands/update-ticket-status.command';
import { ReorderTicketStatusesCommand } from '../../../application/commands/reorder-ticket-statuses.command';
import { DeactivateTicketStatusCommand } from '../../../application/commands/deactivate-ticket-status.command';
import { ActivateTicketStatusCommand } from '../../../application/commands/activate-ticket-status.command';
import { DeleteTicketStatusCommand } from '../../../application/commands/delete-ticket-status.command';
import { ListTicketStatusesQuery } from '../../../application/queries/list-ticket-statuses.query';
import { toTicketStatusResponse } from '../../../application/ticket-status-response';
import { CreateTicketStatusRequest } from '../dto/create-ticket-status.request';
import { UpdateTicketStatusRequest } from '../dto/update-ticket-status.request';
import { ReorderTicketStatusesRequest } from '../dto/reorder-ticket-statuses.request';
import { DeactivateTicketStatusRequest } from '../dto/deactivate-ticket-status.request';
import { NestEventPublisher } from '../../../../shared/infrastructure/nest-event-publisher';
import { Workspace } from '../../../../workspace/domain/entities/workspace';
import { MovedTicket } from '../../../domain/repositories/workspace-ticket-status.repository';
import { AnnounceMovedTickets } from '../../../domain/services/ticket-status-announce-moves';

/** How many ids of the tickets moved the status's own entry keeps. */
const MAX_LOGGED_TICKET_IDS = 1000;

/**
 * The workspace's ticket statuses: every member reads them, those who manage the workspace's
 * settings change them. The seeded name is null; the client shows it translated.
 */
@Controller('workspaces/:slug/ticket-statuses')
export class TicketStatusController {
  constructor(
    @Inject() private readonly statusRepository: TypeOrmWorkspaceTicketStatusRepository,
    @Inject() private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    @Inject() private readonly memberRepository: TypeOrmWorkspaceMemberRepository,
    @Inject() private readonly idGenerator: UlidGenerator,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
    @Inject() private readonly eventPublisher: NestEventPublisher,
  ) {}

  @Get()
  async list(@Param('slug') slug: string, @CurrentUser() user: AuthUser) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const catalog = new TicketStatusCatalog(this.statusRepository, this.idGenerator);
    const query = new ListTicketStatusesQuery(this.statusRepository, catalog, this.ensurePermission());
    return query.execute({ workspaceId, userId: user.userId, isSystemAdmin: user.isSystemAdmin });
  }

  @Post()
  async create(@Param('slug') slug: string, @Body() body: CreateTicketStatusRequest, @CurrentUser() user: AuthUser) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const command = new CreateTicketStatusCommand(new CreateTicketStatus(this.idGenerator, this.statusRepository), this.ensurePermission());
    const status = await command.execute({ ...this.caller(workspaceId, user), behaviour: body.behaviour, name: body.name, color: body.color });

    await this.audit(AuditAction.TICKET_STATUS_CREATED, status.getId(), workspaceId, user, { ...this.identity(status), color: status.color });
    return toTicketStatusResponse(status, 0);
  }

  /** The whole order of the statuses shown, each once. */
  @Put('reorder')
  async reorder(@Param('slug') slug: string, @Body() body: ReorderTicketStatusesRequest, @CurrentUser() user: AuthUser) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const command = new ReorderTicketStatusesCommand(new ReorderTicketStatuses(this.statusRepository), this.ensurePermission());
    const ordered = await command.execute({ ...this.caller(workspaceId, user), ids: body.ids });

    // The new order by name (an unnamed one by its behaviour), which the log can show; ids it could not
    const order = ordered.filter((s) => isManageableBehaviour(s.behaviour)).map((s) => this.identity(s));
    await this.audit(AuditAction.TICKET_STATUSES_REORDERED, workspaceId, workspaceId, user, { order });
    return this.list(slug, user);
  }

  /** Name, colour or becoming the default of its behaviour; the behaviour itself never changes. */
  @Patch(':id')
  async update(@Param('slug') slug: string, @Param('id') id: string, @Body() body: UpdateTicketStatusRequest, @CurrentUser() user: AuthUser) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const command = new UpdateTicketStatusCommand(new UpdateTicketStatus(this.statusRepository), this.ensurePermission());
    const { status, before, after } = await command.execute({
      ...this.caller(workspaceId, user),
      id,
      name: body.name,
      color: body.color,
      isDefault: body.isDefault,
    });

    await this.audit(AuditAction.TICKET_STATUS_UPDATED, id, workspaceId, user, { ...this.identity(status), before, after });
    return toTicketStatusResponse(status);
  }

  /** With `moveTo`, another active status of the same behaviour, its tickets move there; else they keep it. */
  @Post(':id/deactivate')
  async deactivate(@Param('slug') slug: string, @Param('id') id: string, @Body() body: DeactivateTicketStatusRequest, @CurrentUser() user: AuthUser) {
    const workspace = await this.resolveWorkspace(slug);
    const workspaceId = workspace.getId();
    const command = new DeactivateTicketStatusCommand(new DeactivateTicketStatus(this.statusRepository), this.ensurePermission(), this.announceMoves());
    const { status, movedTo, moved } = await command.execute({
      ...this.caller(workspaceId, user),
      id,
      moveTo: body?.moveTo || null,
      workspaceName: workspace.name,
      workspaceSlug: workspace.slug,
    });

    await this.audit(AuditAction.TICKET_STATUS_DEACTIVATED, id, workspaceId, user, {
      ...this.identity(status),
      ...this.moves(movedTo, moved),
    }, moved.length > 0 ? AuditLevel.WARNING : AuditLevel.INFO);
    return { ...toTicketStatusResponse(status), moved: moved.length };
  }

  @Post(':id/activate')
  async activate(@Param('slug') slug: string, @Param('id') id: string, @CurrentUser() user: AuthUser) {
    const workspaceId = await this.resolveWorkspaceId(slug);
    const command = new ActivateTicketStatusCommand(new ActivateTicketStatus(this.statusRepository), this.ensurePermission());
    const status = await command.execute({ ...this.caller(workspaceId, user), id });

    await this.audit(AuditAction.TICKET_STATUS_ACTIVATED, id, workspaceId, user, this.identity(status));
    return toTicketStatusResponse(status);
  }

  /** One in use needs `moveTo`: another active status of the same behaviour, which takes its tickets. */
  @Delete(':id')
  async remove(@Param('slug') slug: string, @Param('id') id: string, @Query('moveTo') moveTo: string | undefined, @CurrentUser() user: AuthUser) {
    const workspace = await this.resolveWorkspace(slug);
    const workspaceId = workspace.getId();
    const command = new DeleteTicketStatusCommand(new DeleteTicketStatus(this.statusRepository), this.ensurePermission(), this.announceMoves());
    const { status, movedTo, moved } = await command.execute({
      ...this.caller(workspaceId, user),
      id,
      moveTo: moveTo || null,
      workspaceName: workspace.name,
      workspaceSlug: workspace.slug,
    });

    await this.audit(AuditAction.TICKET_STATUS_DELETED, id, workspaceId, user, {
      ...this.identity(status),
      ...this.moves(movedTo, moved),
    }, moved.length > 0 ? AuditLevel.WARNING : AuditLevel.INFO);
    return { moved: moved.length };
  }

  /**
   * The tickets a status handed over, for its own entry; each ticket also gets one in its history.
   * The ids stop at a thousand so the entry stays small; the tickets' entries have them all.
   */
  private moves(movedTo: WorkspaceTicketStatus | null, moved: MovedTicket[]) {
    if (!movedTo || moved.length === 0) return { movedTickets: 0 };
    return {
      movedTickets: moved.length,
      movedToId: movedTo.getId(),
      movedToName: movedTo.name,
      movedTicketIds: moved.slice(0, MAX_LOGGED_TICKET_IDS).map((t) => t.id),
      ...(moved.length > MAX_LOGGED_TICKET_IDS && { movedTicketIdsTruncated: true }),
    };
  }

  private announceMoves(): AnnounceMovedTickets {
    return new AnnounceMovedTickets(this.idGenerator, this.auditLogRepository, this.eventPublisher);
  }

  private caller(workspaceId: string, user: AuthUser) {
    return { workspaceId, userId: user.userId, isSystemAdmin: user.isSystemAdmin };
  }

  /** What tells the status apart in the log: its name, or for an unnamed seeded one its behaviour (translated by the client). */
  private identity(status: WorkspaceTicketStatus) {
    return { name: status.name, behaviour: status.behaviour };
  }

  private ensurePermission(): EnsureWorkspacePermission {
    return new EnsureWorkspacePermission(this.memberRepository);
  }

  private async audit(action: AuditAction, entityId: string, workspaceId: string, user: AuthUser, metadata: Record<string, unknown>, level = AuditLevel.INFO): Promise<void> {
    await new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository).execute({
      action,
      entityType: 'ticket-status',
      entityId,
      userId: user.userId,
      workspaceId,
      metadata,
      category: AuditCategory.CONFIG,
      level,
      source: 'ui',
    });
  }

  private async resolveWorkspaceId(slug: string): Promise<string> {
    return (await this.resolveWorkspace(slug)).getId();
  }

  private async resolveWorkspace(slug: string): Promise<Workspace> {
    const workspace = await this.workspaceRepository.findBySlug(slug);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');
    return workspace;
  }
}
