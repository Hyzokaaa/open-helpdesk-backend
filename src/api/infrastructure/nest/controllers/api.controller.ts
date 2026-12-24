import { departmentNewTicketAssignees } from '../../../../department/domain/services/department-new-ticket-assignees-resolver';
import { TypeOrmDepartmentRepository } from '../../../../department/infrastructure/typeorm/repositories/typeorm-department.repository';
import { TicketTeamParticipate } from '../../../../ticket/domain/services/ticket-team-participate';
import { TypeOrmTicketTeamParticipantRepository } from '../../../../ticket/infrastructure/typeorm/repositories/typeorm-ticket-team-participant.repository';
import { ResolveAssigneePeople } from '../../../../ticket/domain/services/ticket-assignee-people-resolve';
import { TypeOrmTeamMemberRepository } from '../../../../team/infrastructure/typeorm/repositories/typeorm-team-member.repository';
import { stopsEveryEmail } from '../../../../ticket/domain/customer-notices';
import { publicStatusName } from '../../../../ticket-status/domain/ticket-status-public-name';
import { RecordTicketReplyCommand } from '../../../../ticket/application/commands/record-ticket-reply.command';
import { RecordTicketReply } from '../../../../ticket/domain/services/ticket-record-reply';
import { IsWorkspaceTeamMember } from '../../../../workspace/domain/services/workspace-is-team-member';
import { userAuditLabel } from '../../../../user/domain/user-audit-label';
import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  ForbiddenException,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiOkResponse,
  ApiParam,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { ApiKeyScope } from '../../../../api-key/domain/enums/api-key-scope.enum';
import { Throttle } from '@nestjs/throttler';
import { PUBLIC_API_THROTTLE } from '../../../../shared/nest/throttling/throttle.constants';
import { ConfigService } from '@nestjs/config';
import { tokenExchangeTtlFromConfig } from '../token-exchange-ttl';
import { CurrentUser } from '../../../../shared/nest/decorators/current-user.decorator';
import { ApiKeyAuth } from '../../../../shared/nest/decorators/api-key-auth.decorator';
import { AuthUser } from '../../../../shared/nest/strategies/jwt.strategy';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { NestEventPublisher } from '../../../../shared/infrastructure/nest-event-publisher';
import { EntityNotFoundError } from '../../../../shared/domain/errors';
import { CreateTicket } from '../../../../ticket/domain/services/ticket-create';
import { TicketSource } from '../../../../ticket/domain/enums/ticket-source.enum';
import { TicketStatus } from '../../../../ticket/domain/enums/ticket-status.enum';
import { SELECTABLE_STATUSES } from '../../../../ticket/domain/ticket-status-behaviour';
import { TicketPriority } from '../../../../ticket/domain/enums/ticket-priority.enum';
import { UpdateTicket } from '../../../../ticket/domain/services/ticket-update';
import { ChangeTicketStatus } from '../../../../ticket/domain/services/ticket-change-status';
import { AssignTicket } from '../../../../ticket/domain/services/ticket-assign';
import { DeleteTicket } from '../../../../ticket/domain/services/ticket-delete';
import { CreateComment } from '../../../../comment/domain/services/comment-create';
import { CreateTicketCommand } from '../../../../ticket/application/commands/create-ticket.command';
import { UpdateTicketCommand } from '../../../../ticket/application/commands/update-ticket.command';
import { ChangeTicketStatusCommand } from '../../../../ticket/application/commands/change-ticket-status.command';
import { AssignTicketCommand } from '../../../../ticket/application/commands/assign-ticket.command';
import { DeleteTicketCommand } from '../../../../ticket/application/commands/delete-ticket.command';
import { CreateCommentCommand } from '../../../../comment/application/commands/create-comment.command';
import { GetTicketQuery } from '../../../../ticket/application/queries/get-ticket.query';
import { ListTicketsQuery } from '../../../../ticket/application/queries/list-tickets.query';
import { ReopenTicketCommand } from '../../../../ticket/application/commands/reopen-ticket.command';
import { ReopenTicket } from '../../../../ticket/domain/services/ticket-reopen';
import { ReopenTicketRequest } from '../../../../ticket/infrastructure/nest/dto/reopen-ticket.request';
import { ListTicketCommentsQuery } from '../../../../comment/application/queries/list-ticket-comments.query';
import { TypeOrmTicketAiResultRepository } from '../../../../ticket/infrastructure/typeorm/repositories/typeorm-ticket-ai-result.repository';
import { TypeOrmTicketRepository } from '../../../../ticket/infrastructure/typeorm/repositories/typeorm-ticket.repository';
import { TypeOrmWorkspaceTicketStatusRepository } from '../../../../ticket-status/infrastructure/typeorm/repositories/typeorm-workspace-ticket-status.repository';
import { TicketStatusCatalog } from '../../../../ticket-status/domain/ticket-status-catalog';
import { TypeOrmTicketPortalAccessRepository } from '../../../../ticket/infrastructure/typeorm/repositories/typeorm-ticket-portal-access.repository';
import { EnsureTicketPortalAccess } from '../../../../ticket/domain/services/ticket-portal-access-ensure';
import { TypeOrmCommentRepository } from '../../../../comment/infrastructure/typeorm/repositories/typeorm-comment.repository';
import { TypeOrmWorkspaceRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace.repository';
import { TypeOrmWorkspaceMemberRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace-member.repository';
import { TypeOrmUserRepository } from '../../../../user/infrastructure/typeorm/repositories/typeorm-user.repository';
import { TypeOrmAuditLogRepository } from '../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { TypeOrmCustomFieldDefinitionRepository } from '../../../../custom-field/infrastructure/typeorm/repositories/typeorm-custom-field-definition.repository';
import { EnsureWorkspacePermission } from '../../../../workspace/domain/services/workspace-ensure-permission';
import { EnsureTicketAccess } from '../../../../ticket/domain/services/ticket-ensure-access';
import { TypeOrmTicketParticipantRepository } from '../../../../ticket/infrastructure/typeorm/repositories/typeorm-ticket-participant.repository';
import { CreateAuditLogEntry } from '../../../../audit-log/domain/services/audit-log-create';
import { ValidateCustomFieldValues } from '../../../../custom-field/domain/services/custom-field-validate-values';
import { PaginationDto } from '../../../../shared/nest/dto/pagination.dto';
import { FILTER_NONE } from '../../../../ticket/infrastructure/nest/dto/ticket-filter.dto';
import { ApiTicketFilterDto } from '../dto/api-ticket-filter.dto';
import { ApiOrganizationFilterDto } from '../dto/api-organization-filter.dto';
import { ApiMemberFilterDto } from '../dto/api-member-filter.dto';
import { ListWorkspaceMembersPageQuery } from '../../../../workspace/application/queries/list-workspace-members-page.query';
import { WorkspaceFeatureAccess } from '../../../../workspace/infrastructure/nest/services/workspace-feature-access';
import { WorkspaceFeature } from '../../../../workspace/domain/workspace-features';
import { RequiresFeature } from '../../../../workspace/infrastructure/nest/decorators/requires-feature.decorator';
import { CreateApiTicketRequest } from '../dto/create-api-ticket.request';
import { UpdateApiTicketRequest } from '../dto/update-api-ticket.request';
import { CreateApiCommentRequest } from '../dto/create-api-comment.request';
import { ExchangeTokenRequest } from '../dto/exchange-token.request';
import {
  API_RESPONSE_EXTRA_MODELS,
  ApiCommentPage,
  ApiCreatedComment,
  ApiCreatedTicket,
  ApiExchangedToken,
  ApiMember,
  ApiMemberPage,
  ApiOrganization,
  ApiOrganizationPage,
  ApiTicketDetail,
  ApiTicketStatus,
  ApiTicketPage,
  ApiUpdatedTicket,
  ApiReopenedTicket,
} from '../dto/api-responses';
import { ApiScopedOperation } from '../openapi/api-operation.decorators';
import { API_KEY_SECURITY_SCHEME } from '../openapi/api-docs.constants';
import { ExchangeToken } from '../../../../user/domain/services/user-exchange-token';
import { ExchangeTokenCommand } from '../../../../user/application/commands/exchange-token.command';
import { AddWorkspaceMember } from '../../../../workspace/domain/services/workspace-add-member';
import { CreateUser } from '../../../../user/domain/services/user-create';
import { ResolveOnBehalfOfCommand } from '../../../../ticket/application/commands/resolve-on-behalf-of.command';
import { RecordAutoCreated } from '../../../../audit-log/domain/services/audit-log-record-auto-created';
import { WorkspaceRole } from '../../../../workspace/domain/enums/workspace-role.enum';
import { JwtTokenService } from '../../../../shared/infrastructure/jwt-token-service';
import { BcryptPasswordHasher } from '../../../../shared/infrastructure/bcrypt-password-hasher';
import { EnsureTicketReferences } from '../../../../ticket/domain/services/ticket-ensure-references';
import { ResolveTicketReferenceLabels } from '../../../../ticket/domain/services/ticket-resolve-reference-labels';
import { EnsureTicketAssignee } from '../../../../ticket/domain/services/ticket-ensure-assignee';
import { EnsureTicketAssignees } from '../../../../ticket/domain/services/ticket-ensure-assignees';
import { DescribeTicketAssignees } from '../../../../ticket/domain/services/ticket-assignees-describe';
import { TicketAssignee } from '../../../../ticket/domain/ticket-assignees';
import { TypeOrmTeamRepository } from '../../../../team/infrastructure/typeorm/repositories/typeorm-team.repository';
import { TypeOrmTicketCategoryRepository } from '../../../../project/infrastructure/typeorm/repositories/typeorm-ticket-category.repository';
import { TypeOrmTagRepository } from '../../../../tag/infrastructure/typeorm/repositories/typeorm-tag.repository';
import { TicketReferenceFormats } from '../../../../ticket/domain/services/ticket-reference-formats';
import { ensureAssignmentFits } from '../../../../ticket/domain/ticket-assignment-rule';
import { TypeOrmWorkspaceTicketReferenceRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace-ticket-reference.repository';
import { workspaceLanguage } from '../../../../workspace/domain/workspace-language';
import { TypeOrmSystemLanguageSettingsRepository } from '../../../../user/infrastructure/typeorm/repositories/typeorm-system-language-settings.repository';
import { TypeOrmOrganizationRepository } from '../../../../organization/infrastructure/typeorm/repositories/typeorm-organization.repository';
import { FindOrganizationByReference } from '../../../../organization/domain/services/organization-find-by-reference';
import { AutoEnrollOrganization } from '../../../../organization/domain/services/organization-auto-enroll';
import { ListOrganizationsPageQuery } from '../../../../organization/application/queries/list-organizations-page.query';
import { GetOrganizationQuery } from '../../../../organization/application/queries/get-organization.query';

const TICKET_ID_PARAM = ApiParam({ name: 'id', description: 'Ticket id (ULID), not the TK- number.', example: '01JABCDEF0123456789ABCDEFG' });
/** A ticket with the name of its workspace status, as integrations read it (never translated). */
function withStatusName<T extends { status: string; statusId: string }>(ticket: T, names: Map<string, string>): T & { statusName: string } {
  return { ...ticket, statusName: names.get(ticket.statusId) ?? publicStatusName({ name: null, behaviour: ticket.status }) };
}

const PAGE_QUERY = ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number, from 1.', example: 1 });
const LIMIT_QUERY = ApiQuery({ name: 'limit', required: false, type: Number, description: 'Items per page, 1 to 100. Default 20.', example: 20 });
const ORGANIZATION_ID_PARAM = ApiParam({ name: 'id', description: 'Organization id (ULID), not its reference.', example: '01JABCDEF0123456789ABCDEFG' });

@Controller('api/v1')
@ApiKeyAuth()
@RequiresFeature(WorkspaceFeature.API)
@ApiBearerAuth(API_KEY_SECURITY_SCHEME)
@ApiExtraModels(...API_RESPONSE_EXTRA_MODELS)
@Throttle({ default: PUBLIC_API_THROTTLE })
export class ApiController {
  private readonly tokenExchangeTtl: string;

  constructor(
    @Inject() private readonly ticketRepository: TypeOrmTicketRepository,
    @Inject() private readonly ticketStatusRepository: TypeOrmWorkspaceTicketStatusRepository,
    @Inject() private readonly portalAccessRepository: TypeOrmTicketPortalAccessRepository,
    @Inject() private readonly commentRepository: TypeOrmCommentRepository,
    @Inject() private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    @Inject() private readonly ticketReferenceRepository: TypeOrmWorkspaceTicketReferenceRepository,
    @Inject() private readonly memberRepository: TypeOrmWorkspaceMemberRepository,
    @Inject() private readonly userRepository: TypeOrmUserRepository,
    @Inject() private readonly languageSettingsRepository: TypeOrmSystemLanguageSettingsRepository,
    @Inject() private readonly idGenerator: UlidGenerator,
    @Inject() private readonly eventPublisher: NestEventPublisher,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
    @Inject() private readonly customFieldDefinitionRepository: TypeOrmCustomFieldDefinitionRepository,
    @Inject() private readonly tokenService: JwtTokenService,
    @Inject() private readonly passwordHasher: BcryptPasswordHasher,
    @Inject() private readonly participantRepository: TypeOrmTicketParticipantRepository,
    @Inject() private readonly ticketCategoryRepository: TypeOrmTicketCategoryRepository,
    @Inject() private readonly tagRepository: TypeOrmTagRepository,
    @Inject() private readonly organizationRepository: TypeOrmOrganizationRepository,
    config: ConfigService,
    @Inject() private readonly ticketAiResultRepository: TypeOrmTicketAiResultRepository,
    @Inject() private readonly teamRepository: TypeOrmTeamRepository,
    @Inject() private readonly teamMemberRepository: TypeOrmTeamMemberRepository,
    @Inject() private readonly ticketTeamParticipantRepository: TypeOrmTicketTeamParticipantRepository,
    @Inject() private readonly departmentRepository: TypeOrmDepartmentRepository,
    private readonly features: WorkspaceFeatureAccess,
  ) {
    this.tokenExchangeTtl = tokenExchangeTtlFromConfig(config);
  }

  // --- Tickets ---

  @Get('tickets')
  @ApiTags('Tickets')
  @ApiScopedOperation({
    scope: ApiKeyScope.TICKETS_READ,
    summary: 'List tickets',
    description: "Paginated tickets of the key's workspace, newest first unless `sortBy` says otherwise. If the key creator's role only lets them see their own tickets, only those are returned.",
    validates: true,
  })
  @ApiOkResponse({ type: ApiTicketPage })
  @PAGE_QUERY
  @LIMIT_QUERY
  @ApiQuery({ name: 'search', required: false, description: 'Text searched in title and body. A ticket number (`TK-000042`, `TK-ACME-000042`, `42`) also matches that ticket.' })
  @ApiQuery({ name: 'status', required: false, enum: SELECTABLE_STATUSES, enumName: 'TicketStatus', isArray: true, style: 'form', explode: false, description: 'One status or several, comma-separated; tickets in any of them match.', example: 'open,pending' })
  @ApiQuery({ name: 'statusId', required: false, isArray: true, style: 'form', explode: false, description: 'One workspace status id or several, comma-separated (see `GET /ticket-statuses`); tickets in any of them match.' })
  @ApiQuery({ name: 'excludeStatus', required: false, description: 'Comma-separated statuses to leave out.', example: 'resolved,discarded' })
  @ApiQuery({ name: 'priority', required: false, enum: TicketPriority, enumName: 'TicketPriority', isArray: true, style: 'form', explode: false, description: 'One priority or several, comma-separated.', example: 'high,critical' })
  @ApiQuery({ name: 'tagIds', required: false, description: 'Comma-separated tag ids; tickets with any of them match.' })
  @ApiQuery({ name: 'assigneeId', required: false, description: 'User id of an agent: the tickets they have, assigned to them directly or to a team of theirs.' })
  @ApiQuery({ name: 'reporterId', required: false, description: 'User id of who opened the ticket.' })
  @ApiQuery({ name: 'organizationId', required: false, description: 'One organization id or several, comma-separated; `none` matches the tickets without an organization.', example: '01JABCDEF0123456789ABCDEFG' })
  @ApiQuery({ name: 'organizationReference', required: false, description: 'The reference of an organization of the workspace (see `GET /organizations`), in any case: only its tickets. A reference no organization has matches no ticket. With `organizationId`, both must agree.', example: 'AVM' })
  @ApiQuery({
    name: 'sortBy',
    required: false,
    enum: ['createdAt', 'lastActivityAt', 'ticketNumber', 'name', 'priority', 'status', 'categoryId', 'departmentId', 'organizationId'],
    description: 'Sort field. Unknown values fall back to `createdAt`.',
  })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['ASC', 'DESC'], description: 'Default `DESC`.' })
  async listTickets(
    @Query() filters: ApiTicketFilterDto,
    @CurrentUser() user: AuthUser,
  ) {
    this.requireScope(user, ApiKeyScope.TICKETS_READ);
    const workspaceId = this.resolveWorkspaceId(user);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const query = new ListTicketsQuery(
      this.ticketRepository,
      ensurePermission,
      new TicketReferenceFormats(this.ticketReferenceRepository),
      new FindOrganizationByReference(this.organizationRepository),
    );
    const page = await query.execute({
      workspaceId,
      userId: user.userId,
      filters: {
        search: filters.search,
        statuses: filters.status,
        statusIds: filters.statusId,
        excludeStatus: filters.excludeStatus,
        priorities: filters.priority,
        tagIds: filters.tagIds,
        assigneeId: filters.assigneeId,
        reporterId: filters.reporterId,
        organizationIds: filters.organizationId?.map((id) => (id === FILTER_NONE ? null : id)),
        sortBy: filters.sortBy,
        sortOrder: filters.sortOrder,
      },
      organizationReference: filters.organizationReference,
      page: filters.page,
      limit: filters.limit,
      isSystemAdmin: user.isSystemAdmin,
    });
    const names = await this.statusNames(workspaceId);
    return { ...page, items: page.items.map((ticket) => withStatusName(ticket, names)) };
  }

  @Get('tickets/:id')
  @ApiTags('Tickets')
  @ApiScopedOperation({ scope: ApiKeyScope.TICKETS_READ, summary: 'Get a ticket', addressesTicket: true })
  @TICKET_ID_PARAM
  @ApiOkResponse({ type: ApiTicketDetail })
  async getTicket(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    this.requireScope(user, ApiKeyScope.TICKETS_READ);
    const workspaceId = this.resolveWorkspaceId(user);
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const ensureAccess = new EnsureTicketAccess(this.ticketRepository, ensurePermission, this.participantRepository, this.ticketTeamParticipantRepository);
    const query = new GetTicketQuery(this.ticketRepository, ensureAccess);
    const ticket = await query.execute({
      ticketId: id,
      workspaceId,
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
    });
    // emailsDisabled stays for integrations written before customerNotices: derived, read-only
    return { ...withStatusName(ticket, await this.statusNames(workspaceId)), emailsDisabled: stopsEveryEmail(ticket.customerNotices) };
  }

  @Post('tickets')
  @ApiTags('Tickets')
  @ApiScopedOperation({
    scope: ApiKeyScope.TICKETS_WRITE,
    summary: 'Create a ticket',
    description: "Opens a ticket in the key's workspace with source `api`. It is reported by the key creator or, with `onBehalfOf`, by that customer, who then gets the confirmation email with their portal link. Category and tags must belong to the workspace, and required custom fields must be sent. As in the other channels, the ticket gets the organization whose email domains include the reporter's, and a reporter without an organization joins it.",
    validates: true,
  })
  @ApiCreatedResponse({ type: ApiCreatedTicket })
  async createTicket(
    @Body() body: CreateApiTicketRequest,
    @CurrentUser() user: AuthUser,
  ) {
    this.requireScope(user, ApiKeyScope.TICKETS_WRITE);
    const workspaceId = this.resolveWorkspaceId(user);
    const workspace = await this.workspaceRepository.findById(workspaceId);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');

    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const service = new CreateTicket(this.idGenerator, this.ticketRepository, new EnsureTicketPortalAccess(this.idGenerator, this.portalAccessRepository), this.ticketStatuses(), this.newTicketAssignees());
    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);

    // A ticket opened for a customer is theirs, as in the web app; the key creator registers it
    let reporter = { userId: user.userId, email: user.email };
    if (body.onBehalfOf) {
      const resolveOnBehalfOf = new ResolveOnBehalfOfCommand(
        ensurePermission,
        this.userRepository,
        this.memberRepository,
        new CreateUser(this.idGenerator, this.userRepository, this.passwordHasher, this.languageSettingsRepository),
        new AddWorkspaceMember(this.idGenerator, this.memberRepository),
        new RecordAutoCreated(auditLog),
      );
      reporter = await resolveOnBehalfOf.execute({
        email: body.onBehalfOf,
        workspaceId: workspace.getId(),
        language: workspaceLanguage(workspace),
        userId: user.userId,
        isSystemAdmin: user.isSystemAdmin,
        source: 'api',
      });
    }

    // The organization of the reporter's email domain, as the web app, portal and email set it; it is
    // known before the ticket is created, so its reference can go into the ticket's
    const { organizationId } = await new AutoEnrollOrganization(this.organizationRepository).execute(reporter.email, workspace.getId());

    const validateCustomFields = new ValidateCustomFieldValues(this.customFieldDefinitionRepository, this.features);
    const command = new CreateTicketCommand(service, ensurePermission, this.userRepository, this.eventPublisher, auditLog, validateCustomFields, undefined, this.createEnsureReferences());
    const result = await command.execute({
      name: body.name,
      description: body.description ?? '',
      priority: body.priority,
      categoryId: body.categoryId,
      workspaceId: workspace.getId(),
      workspaceName: workspace.name,
      workspaceSlug: workspace.slug,
      userId: reporter.userId,
      userEmail: reporter.email,
      tagIds: body.tagIds,
      customFields: body.customFields,
      organizationId,
      source: TicketSource.API,
      registeredById: body.onBehalfOf ? user.userId : null,
      isSystemAdmin: user.isSystemAdmin,
      apiKeyId: user.apiKeyId,
    });

    // A reporter without an organization joins the one the ticket got
    if (organizationId) {
      const member = await this.memberRepository.findByWorkspaceAndUser(workspace.getId(), reporter.userId);
      if (member && !member.organizationId) {
        member.organizationId = organizationId;
        await this.memberRepository.update(member);
      }
    }

    return result;
  }

  @Patch('tickets/:id')
  @ApiTags('Tickets')
  @ApiScopedOperation({
    scope: ApiKeyScope.TICKETS_WRITE,
    summary: 'Update a ticket',
    description: 'Send only the fields to change. They are applied in this order, each as its own step: `assignees`, then `status`, then the remaining fields. A step that fails stops the request but does not undo the steps before it.\n\nThe status can be sent by what it does (`status`), landing on the workspace\'s default status of it, or as one of the workspace\'s statuses (`statusId`, see `GET /ticket-statuses`).\n\nStatus and assignees follow one rule: `open` is the queue, with nobody assigned, while `pending`, `in-progress` and `waiting` always have somebody. Sent together they must fit, or it is a 400 before any step (`open` with somebody in `assignees`, or work with `assignees: []`). Sent alone, the other follows: assigning an `open` ticket makes it `pending`, unassigning work makes it `open`, moving to `open` unassigns it, and moving an unassigned ticket to work assigns it to the key\'s creator (400 if they cannot hold tickets). `waiting` stops the SLA clock until the ticket leaves it; a reply from the customer takes it back to `in-progress`.\n\nThe response holds the updated fields when any field other than `status` or `assignees` was sent, and only the `id` otherwise.',
    validates: true,
    addressesTicket: true,
  })
  @TICKET_ID_PARAM
  @ApiOkResponse({ type: ApiUpdatedTicket })
  async updateTicket(
    @Param('id') id: string,
    @Body() body: UpdateApiTicketRequest,
    @CurrentUser() user: AuthUser,
  ) {
    this.requireScope(user, ApiKeyScope.TICKETS_WRITE);
    const workspaceId = this.resolveWorkspaceId(user);
    const workspace = await this.workspaceRepository.findById(workspaceId);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');

    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);

    // The status asked for, by behaviour or as one of the workspace's: what it does steers the steps
    const wantsStatus = !!body.status || !!body.statusId;
    const behaviour = body.statusId
      ? (await this.ticketStatuses().requested(workspace.getId(), { status: body.status, statusId: body.statusId }, (await this.ticketRepository.findById(id))?.statusId)).behaviour
      : body.status;

    // Both at once must fit (the queue takes nobody, work needs somebody), checked before any step
    const both = wantsStatus && body.assignees !== undefined;
    if (both) ensureAssignmentFits(behaviour!, body.assignees!);

    const changeStatus = async () => {
      const statusService = new ChangeTicketStatus(this.ticketRepository, this.ticketStatuses());
      const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
      const statusCommand = new ChangeTicketStatusCommand(statusService, this.ticketRepository, ensurePermission, this.eventPublisher, auditLog, new EnsureTicketAssignee(this.memberRepository), userAuditLabel(this.userRepository), this.describeAssignees());
      await statusCommand.execute({
        ticketId: id,
        status: body.status,
        statusId: body.statusId,
        workspaceId: workspace.getId(),
        workspaceName: workspace.name,
        workspaceSlug: workspace.slug,
        userId: user.userId,
        isSystemAdmin: user.isSystemAdmin,
        apiKeyId: user.apiKeyId,
      });
    };

    const changeAssignees = async (assignees: TicketAssignee[]) => {
      const assignService = new AssignTicket(this.ticketRepository, this.ticketStatuses());
      const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
      const assignCommand = new AssignTicketCommand(assignService, this.ticketRepository, ensurePermission, this.eventPublisher, auditLog, this.ensureAssignees());
      const describe = new DescribeTicketAssignees(this.userRepository, this.teamRepository);
      await assignCommand.execute({
        ticketId: id,
        assignees,
        labelOf: (list) => describe.execute(list),
        workspaceId: workspace.getId(),
        workspaceName: workspace.name,
        workspaceSlug: workspace.slug,
        userId: user.userId,
        isSystemAdmin: user.isSystemAdmin,
        apiKeyId: user.apiKeyId,
      });
    };

    // With both, the assignee goes first, so the status lands on whoever was asked for rather than
    // on the key's creator; to the queue, the status alone lets go of whoever had it
    if (both && behaviour === TicketStatus.OPEN) {
      await changeStatus();
    } else {
      if (body.assignees !== undefined) await changeAssignees(body.assignees);
      if (wantsStatus) await changeStatus();
    }

    // Handle field updates
    const hasFieldUpdates = body.name !== undefined || body.description !== undefined ||
      body.priority !== undefined || body.categoryId !== undefined ||
      body.tagIds !== undefined || body.customFields !== undefined;

    if (hasFieldUpdates) {
      const updateService = new UpdateTicket(this.ticketRepository, undefined, this.ticketAiResultRepository);
      const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
      const validateCustomFields = new ValidateCustomFieldValues(this.customFieldDefinitionRepository, this.features);
      const updateCommand = new UpdateTicketCommand(updateService, this.ticketRepository, ensurePermission, auditLog, validateCustomFields, this.createEnsureReferences(), this.createResolveLabels(), this.eventPublisher);
      return updateCommand.execute({
        ticketId: id,
        workspaceId: workspace.getId(),
        workspaceName: workspace.name,
        workspaceSlug: workspace.slug,
        userId: user.userId,
        name: body.name,
        description: body.description,
        priority: body.priority,
        categoryId: body.categoryId,
        tagIds: body.tagIds,
        customFields: body.customFields,
        isSystemAdmin: user.isSystemAdmin,
        apiKeyId: user.apiKeyId,
      });
    }

    return { id };
  }

  @Delete('tickets/:id')
  @ApiTags('Tickets')
  @ApiScopedOperation({
    scope: ApiKeyScope.TICKETS_WRITE,
    summary: 'Delete a ticket',
    description: "The key creator's role must allow deleting tickets.",
    addressesTicket: true,
  })
  @TICKET_ID_PARAM
  @ApiOkResponse({ description: 'Deleted. The body is empty.' })
  async deleteTicket(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    this.requireScope(user, ApiKeyScope.TICKETS_WRITE);
    const workspaceId = this.resolveWorkspaceId(user);
    const workspace = await this.workspaceRepository.findById(workspaceId);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const service = new DeleteTicket(this.ticketRepository);
    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    const command = new DeleteTicketCommand(service, ensurePermission, this.ticketRepository, auditLog, this.eventPublisher);
    return command.execute({
      ticketId: id,
      workspaceId,
      workspaceName: workspace.name,
      workspaceSlug: workspace.slug,
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
      apiKeyId: user.apiKeyId,
    });
  }

  // --- Comments ---

  @Get('tickets/:id/comments')
  @ApiTags('Comments')
  @ApiScopedOperation({ scope: ApiKeyScope.COMMENTS_READ, summary: 'List the comments of a ticket', validates: true, addressesTicket: true })
  @TICKET_ID_PARAM
  @PAGE_QUERY
  @LIMIT_QUERY
  @ApiOkResponse({ type: ApiCommentPage })
  async listComments(
    @Param('id') id: string,
    @Query() pagination: PaginationDto,
    @CurrentUser() user: AuthUser,
  ) {
    this.requireScope(user, ApiKeyScope.COMMENTS_READ);
    const workspaceId = this.resolveWorkspaceId(user);
    const query = new ListTicketCommentsQuery(this.commentRepository, this.createEnsureTicketAccess());
    return query.execute({
      ticketId: id,
      workspaceId,
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
      page: pagination.page,
      limit: pagination.limit,
    });
  }

  @Post('tickets/:id/reopen')
  @ApiTags('Tickets')
  @ApiScopedOperation({
    scope: ApiKeyScope.TICKETS_WRITE,
    summary: 'Reopen a ticket',
    description: 'Takes a `resolved` or `discarded` ticket back to work, with a reason and a note of at least 20 characters that only the team sees. It goes back to `in-progress` with whoever had it, or to `open` when that person is no longer on the team. Send `status` to choose where it goes (`open`, `pending` or `in-progress`), or `statusId` for one of the workspace\'s statuses of those, and `assignees` to choose who takes it (agents and teams); both the queue and choosing someone need the assign permission, and `open` takes nobody. The key creator needs the reopen permission. Sends the `ticket.reopened` webhook, besides `ticket.statusChanged`.',
    validates: true,
    addressesTicket: true,
  })
  @TICKET_ID_PARAM
  @ApiCreatedResponse({ type: ApiReopenedTicket })
  async reopenTicket(
    @Param('id') id: string,
    @Body() body: ReopenTicketRequest,
    @CurrentUser() user: AuthUser,
  ) {
    this.requireScope(user, ApiKeyScope.TICKETS_WRITE);
    const workspaceId = this.resolveWorkspaceId(user);
    const workspace = await this.workspaceRepository.findById(workspaceId);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');
    await this.createEnsureTicketAccess().ensureFull({ ticketId: id, userId: user.userId, workspaceId, isSystemAdmin: user.isSystemAdmin });

    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    const command = new ReopenTicketCommand(new ReopenTicket(this.ticketRepository, this.memberRepository, this.ticketStatuses()), ensurePermission, this.eventPublisher, auditLog, userAuditLabel(this.userRepository), this.ensureAssignees(), this.describeAssignees());
    const result = await command.execute({
      ticketId: id,
      reason: body.reason,
      note: body.note,
      assignees: body.assignees,
      status: body.status,
      statusId: body.statusId,
      workspaceId,
      workspaceName: workspace.name,
      workspaceSlug: workspace.slug,
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
      apiKeyId: user.apiKeyId,
    });
    return { id: result.id, status: result.status, statusId: result.statusId, assignees: result.assignees, reopenCount: result.reopenCount };
  }

  @Post('tickets/:id/comments')
  @ApiTags('Comments')
  @ApiScopedOperation({
    scope: ApiKeyScope.COMMENTS_WRITE,
    summary: 'Add a comment',
    description: 'Adds a comment authored by the key creator, who must be able to contribute to the ticket.',
    validates: true,
    addressesTicket: true,
  })
  @TICKET_ID_PARAM
  @ApiCreatedResponse({ type: ApiCreatedComment })
  async createComment(
    @Param('id') id: string,
    @Body() body: CreateApiCommentRequest,
    @CurrentUser() user: AuthUser,
  ) {
    this.requireScope(user, ApiKeyScope.COMMENTS_WRITE);
    const workspaceId = this.resolveWorkspaceId(user);
    const workspace = await this.workspaceRepository.findById(workspaceId);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');

    const service = new CreateComment(this.idGenerator, this.commentRepository);
    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    const command = new CreateCommentCommand(
      service,
      this.createEnsureTicketAccess(),
      this.ticketRepository,
      this.workspaceRepository,
      this.userRepository,
      this.eventPublisher,
      auditLog,
      undefined,
      undefined,
      new ChangeTicketStatusCommand(
        new ChangeTicketStatus(this.ticketRepository, this.ticketStatuses()),
        this.ticketRepository,
        new EnsureWorkspacePermission(this.memberRepository),
        this.eventPublisher,
        auditLog,
        new EnsureTicketAssignee(this.memberRepository),
        userAuditLabel(this.userRepository),
      ),
      new RecordTicketReplyCommand(
        new RecordTicketReply(this.ticketRepository, new IsWorkspaceTeamMember(this.memberRepository, this.userRepository), this.ticketStatuses()),
        this.eventPublisher,
        auditLog,
      ),
      new IsWorkspaceTeamMember(this.memberRepository, this.userRepository),
      {
        participate: new TicketTeamParticipate(this.idGenerator, this.ticketTeamParticipantRepository, this.teamRepository, auditLog),
        people: new ResolveAssigneePeople(this.teamMemberRepository, this.memberRepository),
      },
    );
    return command.execute({
      content: body.content,
      ticketId: id,
      authorId: user.userId,
      workspaceSlug: workspace.slug,
      isSystemAdmin: user.isSystemAdmin,
      apiKeyId: user.apiKeyId,
      statusId: body.statusId,
      discardReason: body.discardReason,
      internal: body.internal,
    });
  }

  // --- Ticket statuses ---

  @Get('ticket-statuses')
  @ApiTags('Tickets')
  @ApiScopedOperation({
    scope: ApiKeyScope.TICKETS_READ,
    summary: 'List ticket statuses',
    description: "The statuses of the key's workspace, in its order, deactivated ones included. Each does what its `behaviour` says, and every ticket is in one of them (`statusId`). Send a `statusId` to move a ticket to one; sending only `status` lands on the behaviour's default.",
  })
  @ApiOkResponse({ type: ApiTicketStatus, isArray: true })
  async listTicketStatuses(@CurrentUser() user: AuthUser) {
    this.requireScope(user, ApiKeyScope.TICKETS_READ);
    const workspaceId = this.resolveWorkspaceId(user);
    await new EnsureWorkspacePermission(this.memberRepository).execute({ workspaceId, userId: user.userId, isSystemAdmin: user.isSystemAdmin });
    const statuses = await this.ticketStatuses().all(workspaceId);
    return statuses.map((s) => ({
      id: s.getId(),
      name: publicStatusName(s),
      translations: s.translations,
      behaviour: s.behaviour,
      color: s.color,
      position: s.position,
      isDefault: s.isDefault,
      isActive: s.isActive,
      isBuiltIn: s.isSystem,
    }));
  }

  // --- Members ---

  @Get('members')
  @ApiTags('Members')
  @ApiScopedOperation({
    scope: ApiKeyScope.MEMBERS_READ,
    summary: 'List workspace members',
    description: "Paginated members of the key's workspace, staff and contacts, by name.",
    validates: true,
  })
  @ApiOkResponse({ type: ApiMemberPage })
  @PAGE_QUERY
  @LIMIT_QUERY
  @ApiQuery({ name: 'search', required: false, description: 'Text the name or email contains, in any case.', example: 'jane' })
  @ApiQuery({ name: 'role', required: false, enum: WorkspaceRole, enumName: 'WorkspaceRole', description: 'Only members with this role.' })
  async listMembers(
    @Query() filters: ApiMemberFilterDto,
    @CurrentUser() user: AuthUser,
  ) {
    this.requireScope(user, ApiKeyScope.MEMBERS_READ);
    const workspaceId = this.resolveWorkspaceId(user);
    return new ListWorkspaceMembersPageQuery(this.memberRepository, new EnsureWorkspacePermission(this.memberRepository)).execute({
      workspaceId,
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
      search: filters.search,
      role: filters.role,
      page: filters.page,
      limit: filters.limit,
    });
  }

  // --- Organizations ---

  @Get('organizations')
  @ApiTags('Organizations')
  @ApiScopedOperation({
    scope: ApiKeyScope.ORGANIZATIONS_READ,
    summary: 'List organizations',
    description: "Paginated organizations of the key's workspace, by name. Internal notes are not included.",
    validates: true,
  })
  @ApiOkResponse({ type: ApiOrganizationPage })
  @PAGE_QUERY
  @LIMIT_QUERY
  @ApiQuery({ name: 'reference', required: false, description: 'Exact reference, in any case. At most one organization has it.', example: 'AVM' })
  @ApiQuery({ name: 'search', required: false, description: 'Text the name contains, in any case.', example: 'storage' })
  @ApiQuery({ name: 'domain', required: false, description: 'An email domain of the organization, exact.', example: 'avm.example' })
  async listOrganizations(
    @Query() filters: ApiOrganizationFilterDto,
    @CurrentUser() user: AuthUser,
  ) {
    this.requireScope(user, ApiKeyScope.ORGANIZATIONS_READ);
    const workspaceId = this.resolveWorkspaceId(user);
    const query = new ListOrganizationsPageQuery(this.organizationRepository, new EnsureWorkspacePermission(this.memberRepository));
    return query.execute({
      workspaceId,
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
      reference: filters.reference,
      search: filters.search,
      domain: filters.domain,
      page: filters.page,
      limit: filters.limit,
    });
  }

  @Get('organizations/:id')
  @ApiTags('Organizations')
  @ApiScopedOperation({ scope: ApiKeyScope.ORGANIZATIONS_READ, summary: 'Get an organization', addressesOrganization: true })
  @ORGANIZATION_ID_PARAM
  @ApiOkResponse({ type: ApiOrganization })
  async getOrganization(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    this.requireScope(user, ApiKeyScope.ORGANIZATIONS_READ);
    const workspaceId = this.resolveWorkspaceId(user);
    const query = new GetOrganizationQuery(this.organizationRepository, new EnsureWorkspacePermission(this.memberRepository));
    return query.execute({ id, workspaceId, userId: user.userId, isSystemAdmin: user.isSystemAdmin });
  }

  // --- Auth Exchange ---

  @Post('auth/exchange')
  @ApiTags('Authentication')
  @ApiScopedOperation({
    scope: ApiKeyScope.AUTH_EXCHANGE,
    summary: 'Sign in a user (delegated sign-in)',
    description: "Creates the user if no account has this email, adds them to the key's workspace and returns a session token for them. Without `role` a new person is created as an agent, not as a customer: send `role: user` for customers. An existing account must already be a member of the workspace. Supervisors and admins, existing or new, also require scope `auth:exchange:admin`. System administrators and deactivated users are never signed in. See *Delegated sign-in* in the guide.",
    validates: true,
  })
  @ApiCreatedResponse({ type: ApiExchangedToken })
  async exchangeToken(
    @Body() body: ExchangeTokenRequest,
    @CurrentUser() user: AuthUser,
  ) {
    this.requireScope(user, ApiKeyScope.AUTH_EXCHANGE);
    const workspaceId = this.resolveWorkspaceId(user);

    const service = new ExchangeToken(this.idGenerator, this.userRepository, this.passwordHasher, this.memberRepository, this.languageSettingsRepository);
    const addMember = new AddWorkspaceMember(this.idGenerator, this.memberRepository);
    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    const command = new ExchangeTokenCommand(service, addMember, this.tokenService, this.tokenExchangeTtl, auditLog, this.eventPublisher);

    return command.execute({
      email: body.email,
      firstName: body.firstName,
      lastName: body.lastName,
      role: body.role ?? WorkspaceRole.AGENT,
      workspaceId,
      allowElevatedRoles: user.apiKeyScopes?.includes(ApiKeyScope.AUTH_EXCHANGE_ADMIN) ?? false,
      apiKeyId: user.apiKeyId,
      actorUserId: user.userId,
    });
  }

  /** The public name of each of the workspace's statuses, by id. */
  private async statusNames(workspaceId: string): Promise<Map<string, string>> {
    const statuses = await this.ticketStatuses().all(workspaceId);
    return new Map(statuses.map((s) => [s.getId(), publicStatusName(s)]));
  }

  private ticketStatuses(): TicketStatusCatalog {
    return new TicketStatusCatalog(this.ticketStatusRepository, this.idGenerator);
  }

  private createEnsureTicketAccess(): EnsureTicketAccess {
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    return new EnsureTicketAccess(this.ticketRepository, ensurePermission, this.participantRepository, this.ticketTeamParticipantRepository);
  }

  /** Names agents and teams for the audit log. */
  private describeAssignees(): (list: TicketAssignee[]) => Promise<string | null> {
    const describe = new DescribeTicketAssignees(this.userRepository, this.teamRepository);
    return (list) => describe.execute(list);
  }

  private ensureAssignees(): EnsureTicketAssignees {
    return new EnsureTicketAssignees(new EnsureTicketAssignee(this.memberRepository), this.teamRepository, new ResolveAssigneePeople(this.teamMemberRepository, this.memberRepository));
  }

  private resolveWorkspaceId(user: AuthUser): string {
    if (user.workspaceId) return user.workspaceId;
    throw new ForbiddenException('API key authentication required for this endpoint, or use workspace-scoped endpoints');
  }

  /** Category and tag ids sent by an integration must belong to the key's own workspace. */
  private createEnsureReferences(): EnsureTicketReferences {
    return new EnsureTicketReferences(this.ticketCategoryRepository, undefined, undefined, undefined, this.tagRepository);
  }

  private createResolveLabels(): ResolveTicketReferenceLabels {
    return new ResolveTicketReferenceLabels(this.ticketCategoryRepository, undefined, undefined, undefined, this.tagRepository);
  }

  private requireScope(user: AuthUser, scope: ApiKeyScope): void {
    if (!user.apiKeyScopes) return; // JWT user, no scope restriction
    if (!user.apiKeyScopes.includes(scope)) {
      throw new ForbiddenException('Insufficient API key permissions');
    }
  }

  /** Who a department's new tickets go to. */
  private newTicketAssignees() {
    return departmentNewTicketAssignees({ departments: this.departmentRepository, teams: this.teamRepository, teamMembers: this.teamMemberRepository, members: this.memberRepository });
  }
}
