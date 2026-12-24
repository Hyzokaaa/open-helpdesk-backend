import { departmentNewTicketAssignees } from '../../../../department/domain/services/department-new-ticket-assignees-resolver';
import { TypeOrmTeamRepository } from '../../../../team/infrastructure/typeorm/repositories/typeorm-team.repository';
import { TypeOrmTeamMemberRepository } from '../../../../team/infrastructure/typeorm/repositories/typeorm-team-member.repository';
import { RecordTicketReplyCommand } from '../../../application/commands/record-ticket-reply.command';
import { isRequesterOnly } from '../../../domain/ticket-requester-side';
import { RecordTicketReply } from '../../../domain/services/ticket-record-reply';
import { IsWorkspaceTeamMember } from '../../../../workspace/domain/services/workspace-is-team-member';
import { userAuditLabel } from '../../../../user/domain/user-audit-label';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { ResolvePortalWorkspace } from '../../../domain/services/portal-workspace-resolve';
import { Public } from '../../../../shared/nest/decorators/public.decorator';
import { EntityNotFoundError } from '../../../../shared/domain/errors';
import { UlidGenerator } from '../../../../shared/infrastructure/ulid-generator';
import { RecordAutoCreated } from '../../../../audit-log/domain/services/audit-log-record-auto-created';
import { BcryptPasswordHasher } from '../../../../shared/infrastructure/bcrypt-password-hasher';
import { StorageService } from '../../../../shared/domain/storage-service';
import { STORAGE_SERVICE } from '../../../../shared/shared.module';
import { NestEventPublisher } from '../../../../shared/infrastructure/nest-event-publisher';
import { CreateUser } from '../../../../user/domain/services/user-create';
import { AddWorkspaceMember } from '../../../../workspace/domain/services/workspace-add-member';
import { CreateTicket } from '../../../domain/services/ticket-create';
import { CreateComment } from '../../../../comment/domain/services/comment-create';
import { EnsureWorkspacePermission } from '../../../../workspace/domain/services/workspace-ensure-permission';
import { ClaimStagedAttachments } from '../../../../attachment/domain/services/attachment-claim-staged';
import { StageAttachment } from '../../../../attachment/domain/services/attachment-stage';
import { workspaceLanguage } from '../../../../workspace/domain/workspace-language';
import { StageUploadCommand, StageUploadResponse } from '../../.././../attachment/application/commands/stage-upload.command';
import { TicketPriority } from '../../../domain/enums/ticket-priority.enum';
import { WorkspaceRole } from '../../../../workspace/domain/enums/workspace-role.enum';
import { TicketSource } from '../../../domain/enums/ticket-source.enum';
import { NewCommentEvent, TicketCreatedEvent } from '../../../../email/domain/events';
import { TypeOrmWorkspaceRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace.repository';
import { TypeOrmWorkspaceMemberRepository } from '../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace-member.repository';
import { TypeOrmUserRepository } from '../../../../user/infrastructure/typeorm/repositories/typeorm-user.repository';
import { TypeOrmTicketRepository } from '../../typeorm/repositories/typeorm-ticket.repository';
import { TypeOrmWorkspaceTicketStatusRepository } from '../../../../ticket-status/infrastructure/typeorm/repositories/typeorm-workspace-ticket-status.repository';
import { TicketStatusCatalog } from '../../../../ticket-status/domain/ticket-status-catalog';
import { TypeOrmTicketPortalAccessRepository } from '../../typeorm/repositories/typeorm-ticket-portal-access.repository';
import { EnsureTicketPortalAccess } from '../../../domain/services/ticket-portal-access-ensure';
import { ResolveTicketPortalAccess } from '../../../domain/services/ticket-portal-access-resolve';
import { TypeOrmCommentRepository } from '../../../../comment/infrastructure/typeorm/repositories/typeorm-comment.repository';
import { TypeOrmAttachmentRepository } from '../../../../attachment/infrastructure/typeorm/repositories/typeorm-attachment.repository';
import { TypeOrmCustomFieldDefinitionRepository } from '../../../../custom-field/infrastructure/typeorm/repositories/typeorm-custom-field-definition.repository';
import { WorkspaceFeatureAccess } from '../../../../workspace/infrastructure/nest/services/workspace-feature-access';
import { WorkspaceFeature } from '../../../../workspace/domain/workspace-features';
import { effectivePalette } from '../../../../workspace/domain/workspace-effective-palette';
import { ValidateCustomFieldValues } from '../../../../custom-field/domain/services/custom-field-validate-values';
import { TypeOrmAuditLogRepository } from '../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository';
import { TypeOrmDepartmentRepository } from '../../../../department/infrastructure/typeorm/repositories/typeorm-department.repository';
import { CreateAuditLogEntry } from '../../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../../audit-log/domain/enums/audit-level.enum';
import { CreatePortalTicketRequest } from '../dto/create-portal-ticket.request';
import { CreatePortalCommentRequest } from '../dto/create-portal-comment.request';
import { TypeOrmOrganizationRepository } from '../../../../organization/infrastructure/typeorm/repositories/typeorm-organization.repository';
import { TypeOrmTicketCategoryRepository } from '../../../../project/infrastructure/typeorm/repositories/typeorm-ticket-category.repository';
import { AutoEnrollOrganization } from '../../../../organization/domain/services/organization-auto-enroll';
import { ResolvePortalReporter } from '../../../domain/services/ticket-portal-resolve-reporter';
import { commentPreview } from '../../../../comment/domain/comment-preview';
import { ticketReferenceOf } from '../../../domain/ticket-reference';
import { ReopenPortalTicketRequest } from '../dto/reopen-portal-ticket.request';
import { ReopenTicket } from '../../../domain/services/ticket-reopen';
import { ReopenTicketCommand } from '../../../application/commands/reopen-ticket.command';
import { ReopenTicketAsRequesterCommand } from '../../../application/commands/reopen-ticket-as-requester.command';
import { requesterReopenUntil } from '../../../domain/ticket-requester-reopen';
import { ensureOpenForReply } from '../../../domain/ticket-closed-reply';
import { DEFAULT_REOPEN_WINDOW_DAYS } from '../../../domain/ticket-reopen-window';
import { TypeOrmSystemLanguageSettingsRepository } from '../../../../user/infrastructure/typeorm/repositories/typeorm-system-language-settings.repository';
import { textToHtml } from '../../../../shared/domain/text-to-html';

/** Portal visitors have no account; their staged uploads are claimed only by portal tickets. */
const PORTAL_UPLOADER = 'portal-anonymous';

import { WorkspaceWriteGateResolver } from '../../../../workspace/infrastructure/nest/services/workspace-write-gate.resolver';

@Public()
@Controller('portal')
export class PortalController {
  constructor(
    @Inject() private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    @Inject() private readonly memberRepository: TypeOrmWorkspaceMemberRepository,
    @Inject() private readonly userRepository: TypeOrmUserRepository,
    @Inject() private readonly languageSettingsRepository: TypeOrmSystemLanguageSettingsRepository,
    @Inject() private readonly ticketRepository: TypeOrmTicketRepository,
    @Inject() private readonly ticketStatusRepository: TypeOrmWorkspaceTicketStatusRepository,
    @Inject() private readonly portalAccessRepository: TypeOrmTicketPortalAccessRepository,
    @Inject() private readonly attachmentRepository: TypeOrmAttachmentRepository,
    @Inject() private readonly idGenerator: UlidGenerator,
    @Inject() private readonly passwordHasher: BcryptPasswordHasher,
    @Inject() private readonly eventPublisher: NestEventPublisher,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    @Inject() private readonly customFieldDefinitionRepository: TypeOrmCustomFieldDefinitionRepository,
    @Inject() private readonly commentRepository: TypeOrmCommentRepository,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
    @Inject() private readonly departmentRepository: TypeOrmDepartmentRepository,
    @Inject() private readonly organizationRepository: TypeOrmOrganizationRepository,
    @Inject() private readonly ticketCategoryRepository: TypeOrmTicketCategoryRepository,
    @Inject() private readonly teamRepository: TypeOrmTeamRepository,
    @Inject() private readonly teamMemberRepository: TypeOrmTeamMemberRepository,
    @Inject() private readonly writeGate: WorkspaceWriteGateResolver,
    private readonly features: WorkspaceFeatureAccess,
  ) {}

  /** Answers also when the portal is closed: the page needs to know where to send people */
  @Get(':slug')
  async getPortalInfo(@Param('slug') slug: string) {
    const workspace = await this.workspaceRepository.findBySlugOrAlias(slug);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');

    return {
      name: workspace.name,
      slug: workspace.slug,
      palette: await effectivePalette(this.features, workspace),
      portalEnabled: workspace.portalEnabled,
      publicKbEnabled: workspace.publicKbEnabled,
      // The language the portal starts in, before the browser's; null when not picked
      defaultLanguage: workspaceLanguage(workspace),
      // Its logo above its name; none while suspended (its branding could be what got it suspended)
      logo: workspace.logo && !workspace.isSuspended() ? await this.storage.getPresignedUrl(workspace.logo) : null,
      // Its square icon: the tab's icon, and above its name when it has no logo
      icon: workspace.icon && !workspace.isSuspended() ? await this.storage.getPresignedUrl(workspace.icon) : null,
    };
  }

  @Get(':slug/custom-fields')
  async getCustomFields(@Param('slug') slug: string) {
    const workspace = await new ResolvePortalWorkspace(this.workspaceRepository).execute(slug);

    // Not asked for in a workspace without custom fields
    if (!(await this.features.isAvailable(workspace.getId(), WorkspaceFeature.CUSTOM_FIELDS))) return [];
    const definitions = await this.customFieldDefinitionRepository.findByWorkspaceId(workspace.getId());
    return definitions.map((def) => ({
      id: def.getId(),
      name: def.name,
      type: def.type,
      required: def.required,
      options: def.options,
    }));
  }

  @Get(':slug/departments')
  async getDepartments(@Param('slug') slug: string) {
    const workspace = await new ResolvePortalWorkspace(this.workspaceRepository).execute(slug);

    const departments = await this.departmentRepository.findByWorkspaceId(workspace.getId());
    return departments.map((d) => ({
      id: d.getId(),
      name: d.name,
    }));
  }

  @Post(':slug/tickets')
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  async createTicket(
    @Param('slug') slug: string,
    @Body() body: CreatePortalTicketRequest,
  ) {
    const workspace = await new ResolvePortalWorkspace(this.workspaceRepository).execute(slug);

    // Validate custom fields
    const validateCustomFields = new ValidateCustomFieldValues(this.customFieldDefinitionRepository, this.features);
    const validatedCustomFields = await validateCustomFields.execute({
      workspaceId: workspace.getId(),
      customFields: body.customFields,
      isCreate: true,
    });

    // The portal is anonymous: an address that already has an account gains nothing from this
    // request (no membership, and its portal link only goes to that inbox by email).
    const resolveReporter = new ResolvePortalReporter(
      this.userRepository,
      this.memberRepository,
      new CreateUser(this.idGenerator, this.userRepository, this.passwordHasher, this.languageSettingsRepository),
      new AddWorkspaceMember(this.idGenerator, this.memberRepository),
      new RecordAutoCreated(new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository)),
    );
    const reporter = await resolveReporter.execute({
      workspaceId: workspace.getId(),
      email: body.email,
      // The page's language, which starts in the workspace's; older pages send none
      language: body.language ?? workspaceLanguage(workspace),
      name: body.name,
    });
    const user = reporter.user;

    // Auto-enroll organization by reporter email domain
    const autoEnroll = new AutoEnrollOrganization(this.organizationRepository);
    const { organizationId } = await autoEnroll.execute(body.email, workspace.getId());

    if (organizationId) {
      const member = await this.memberRepository.findByWorkspaceAndUser(workspace.getId(), user.getId());
      if (member && !member.organizationId) {
        member.organizationId = organizationId;
        await this.memberRepository.update(member);
      }
    }

    // Create ticket
    const defaultCategory = await this.ticketCategoryRepository.findBySlugAndWorkspace('issue', workspace.getId());
    const allCategories = defaultCategory ? null : await this.ticketCategoryRepository.findByWorkspaceId(workspace.getId());
    const categoryId = defaultCategory?.getId() ?? allCategories?.[0]?.getId() ?? '';
    const createTicketService = new CreateTicket(this.idGenerator, this.ticketRepository, new EnsureTicketPortalAccess(this.idGenerator, this.portalAccessRepository), this.ticketStatuses(), this.newTicketAssignees());
    const { ticket, reporterAccess, assignedByDepartment, departmentSkipped } = await createTicketService.execute({
      name: body.subject,
      // Typed in a plain text box: kept as the paragraphs the editor writes, like inbound email
      description: textToHtml(body.description),
      priority: TicketPriority.MEDIUM,
      categoryId,
      workspaceId: workspace.getId(),
      reporterId: user.getId(),
      tagIds: [],
      customFields: validatedCustomFields,
      departmentId: body.departmentId ?? null,
      organizationId,
      source: TicketSource.PORTAL,
    });

    // Claim staged attachments
    if (body.uploadTokens?.length) {
      const claimAttachments = new ClaimStagedAttachments(this.attachmentRepository);
      await claimAttachments.execute({
        tokens: body.uploadTokens,
        ticketId: ticket.getId(),
        uploadedById: PORTAL_UPLOADER,
      });
    }

    // Emit ticket created event
    const event: TicketCreatedEvent = {
      ticketId: ticket.getId(),
      ticketName: ticket.name,
      priority: ticket.priority,
      categoryId: ticket.categoryId,
      reporterId: user.getId(),
      reporterName: `${user.firstName} ${user.lastName}`.trim(),
      workspaceId: workspace.getId(),
      workspaceName: workspace.name,
      workspaceSlug: workspace.slug,
      portalToken: reporterAccess.token,
      source: 'portal',
      ...(assignedByDepartment && { assignedByDepartment }),
      ...(departmentSkipped && { departmentSkipped }),
    };
    this.eventPublisher.emit('ticket.created', event);

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.PORTAL_TICKET_CREATED,
      entityType: 'ticket',
      entityId: ticket.getId(),
      userId: user.getId(),
      workspaceId: workspace.getId(),
      metadata: {
        ticketNumber: ticketReferenceOf(ticket),
        email: body.email,
        existingAccount: !reporter.mayRevealPortalLink,
      },
      category: AuditCategory.TICKET,
      level: AuditLevel.INFO,
      source: 'portal',
    });

    return {
      ticketNumber: ticketReferenceOf(ticket),
      // null for an existing account: the link was emailed to its owner instead
      portalToken: reporter.mayRevealPortalLink ? reporterAccess.token : null,
      message: 'Ticket created',
    };
  }

  @Get('tickets/:portalToken')
  async getPortalTicket(@Param('portalToken') portalToken: string) {
    const { ticket, workspace, user: viewer } = await this.resolveAccess(portalToken);
    const creator = ticket.reporterId === viewer.getId() ? viewer : await this.userRepository.findById(ticket.reporterId);

    // Fetch comments with author names and dates
    const comments = await this.commentRepository.findByTicketIdWithDates(ticket.getId());
    const authorIds = [...new Set(comments.map((c) => c.authorId).filter((id): id is string => !!id))];
    const authors = new Map<string, string>();
    // Who answers for the workspace: several customers can write on one ticket, so not being
    // the reporter does not make an author part of the team
    const team = new Set<string>();
    for (const authorId of authorIds) {
      const user = await this.userRepository.findById(authorId);
      if (user) {
        authors.set(authorId, `${user.firstName} ${user.lastName}`.trim());
        const member = await this.memberRepository.findByWorkspaceAndUser(ticket.workspaceId, authorId);
        // Its requester writes as anyone who asks, also when on the team
        if (isRequesterOnly(ticket, authorId)) continue;
        if (user.isSystemAdmin || (member && member.role !== WorkspaceRole.USER)) team.add(authorId);
      }
    }

    // Fetch attachments with presigned URLs; never those of the team's internal notes
    const internalNotes = new Set(await this.commentRepository.findInternalIds(ticket.getId()));
    const attachments = (await this.attachmentRepository.findByTicketId(ticket.getId())).filter((a) => !a.commentId || !internalNotes.has(a.commentId));
    const attachmentList = await Promise.all(
      attachments.map(async (a) => ({
        id: a.getId(),
        originalName: a.originalName,
        mimeType: a.mimeType,
        size: a.size,
        downloadUrl: await this.storage.getPresignedUrl(a.s3Key),
        // Lets the portal show each file with the reply it came with
        commentId: a.commentId,
        createdAt: a.createdAt,
      })),
    );

    const category = ticket.categoryId
      ? await this.ticketCategoryRepository.findById(ticket.categoryId)
      : null;
    // The requester sees the status and category as the team does, in their language when they have one
    const status = await this.ticketStatusRepository.findById(ticket.statusId);

    // The values by the name and type of their field, in the workspace's order: the customer
    // cannot read the field definitions, and an id means nothing to them
    const definitions = await this.customFieldDefinitionRepository.findByWorkspaceId(ticket.workspaceId);
    const values = ticket.customFields ?? {};
    const customFieldValues = definitions
      .filter((def) => values[def.getId()] !== undefined && values[def.getId()] !== null && values[def.getId()] !== '')
      .map((def) => ({ name: def.name, type: def.type, value: values[def.getId()] }));

    return {
      ticketNumber: ticketReferenceOf(ticket),
      name: ticket.name,
      description: ticket.description,
      status: ticket.status,
      statusName: status?.name ?? null,
      statusTranslations: status?.translations ?? {},
      statusColor: status?.color ?? null,
      priority: ticket.priority,
      categoryName: category?.name ?? null,
      categoryTranslations: category?.translations ?? {},
      customFields: ticket.customFields,
      customFieldValues,
      createdAt: ticket.createdAt,
      reporterName: creator ? `${creator.firstName} ${creator.lastName}`.trim() : '',
      workspaceName: workspace?.name ?? '',
      // Already in the portal's address; the page needs it to upload files with a reply
      workspaceSlug: workspace?.slug ?? '',
      workspacePalette: workspace ? await effectivePalette(this.features, workspace) : null,
      workspaceLogo: workspace?.logo && !workspace.isSuspended() ? await this.storage.getPresignedUrl(workspace.logo) : null,
      workspaceIcon: workspace?.icon && !workspace.isSuspended() ? await this.storage.getPresignedUrl(workspace.icon) : null,
      // For the requester only: until when they can say it is not solved, while resolved; null otherwise
      ...(ticket.reporterId === viewer.getId() && { reopenUntil: requesterReopenUntil(ticket, viewer.getId(), workspace?.reopenWindowDays ?? DEFAULT_REOPEN_WINDOW_DAYS) }),
      attachments: attachmentList,
      comments: comments.map((c) => (c.authorId ? {
        id: c.id,
        content: c.content,
        authorName: authors.get(c.authorId) ?? '',
        isReporter: c.authorId === ticket.reporterId,
        // Whose link this is: their own replies, not only the reporter's, sit on their side
        isOwn: c.authorId === viewer.getId(),
        isTeam: team.has(c.authorId),
        createdAt: c.createdAt,
      } : {
        // An automatic message speaks for the workspace; which rule wrote it is the team's business
        id: c.id,
        content: c.content,
        authorName: workspace?.name ?? '',
        isReporter: false,
        isOwn: false,
        isTeam: true,
        automatic: true,
        createdAt: c.createdAt,
      })),
    };
  }

  @Post('tickets/:portalToken/comments')
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  async addPortalComment(
    @Param('portalToken') portalToken: string,
    @Body() body: CreatePortalCommentRequest,
  ) {
    // The reply is the link owner's: the reporter's link or that of another customer on the ticket
    const { ticket, workspace, user: author } = await this.resolveAccess(portalToken);
    // The installation may hold the workspace's data still (e.g. read-only): the customer cannot write either
    await this.writeGate.ensureWritable().execute(workspace.getId());
    // Closed until reopened: the requester reopens it here within the window, or opens a new ticket
    ensureOpenForReply(ticket);

    // Typed in a plain text box: kept as the paragraphs the editor writes, like inbound email
    const content = textToHtml(body.content);
    const createComment = new CreateComment(this.idGenerator, this.commentRepository);
    const comment = await createComment.execute({
      content,
      ticketId: ticket.getId(),
      authorId: author.getId(),
    });

    // Files the customer uploaded while writing, staged anonymously like those of a new ticket
    const uploadTokens = body.uploadTokens ?? [];
    if (uploadTokens.length > 0) {
      await new ClaimStagedAttachments(this.attachmentRepository).execute({
        tokens: uploadTokens,
        ticketId: ticket.getId(),
        uploadedById: PORTAL_UPLOADER,
        commentId: comment.getId(),
      });
    }

    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    await auditLog.execute({
      action: AuditAction.PORTAL_COMMENT_CREATED,
      category: AuditCategory.TICKET,
      level: AuditLevel.INFO,
      source: 'portal',
      // On the ticket, like any other comment, so the reply shows in the ticket's activity
      entityType: 'ticket',
      entityId: ticket.getId(),
      userId: author.getId(),
      workspaceId: ticket.workspaceId,
      metadata: { ticketId: ticket.getId(), commentId: comment.getId(), ticketName: ticket.name, content: commentPreview(comment.content), ...(uploadTokens.length > 0 ? { attachmentsClaimed: uploadTokens.length } : {}) },
    });

    // Tell the team, like any other reply: email to stakeholders, in-app notification and live update
    {
      const event: NewCommentEvent = {
        ticketId: ticket.getId(),
        ticketName: ticket.name,
        ticketNumber: ticketReferenceOf(ticket),
        commentId: comment.getId(),
        authorId: author.getId(),
        authorName: `${author.firstName} ${author.lastName}`.trim(),
        commentContent: content,
        assignees: ticket.assignees,
        mentionedUserIds: [],
        workspaceId: workspace.getId(),
        workspaceName: workspace.name,
        workspaceSlug: workspace.slug,
        mailboxId: ticket.mailboxId,
      };
      this.eventPublisher.emit('comment.created', event);
    }

    // Answering a ticket that waits on them takes it back to work (the team's reply is a first response)
    await new RecordTicketReplyCommand(
      new RecordTicketReply(this.ticketRepository, new IsWorkspaceTeamMember(this.memberRepository, this.userRepository), new TicketStatusCatalog(this.ticketStatusRepository, this.idGenerator)),
      this.eventPublisher,
      auditLog,
    ).execute({ ticketId: ticket.getId(), authorId: author.getId(), workspaceName: workspace.name, workspaceSlug: workspace.slug, source: 'portal' });

    return { message: 'Comment added' };
  }

  /**
   * The requester says it is not solved: the message is published as their reply and the ticket
   * is reopened with it as the reason, within the workspace's window (14 days unless it chose otherwise).
   */
  @Post('tickets/:portalToken/reopen')
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  async reopenPortalTicket(
    @Param('portalToken') portalToken: string,
    @Body() body: ReopenPortalTicketRequest,
  ) {
    const { ticket, workspace, user: author } = await this.resolveAccess(portalToken);
    await this.writeGate.ensureWritable().execute(workspace.getId());
    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    return new ReopenTicketAsRequesterCommand(
      new ReopenTicketCommand(new ReopenTicket(this.ticketRepository, this.memberRepository, this.ticketStatuses()), new EnsureWorkspacePermission(this.memberRepository), this.eventPublisher, auditLog, userAuditLabel(this.userRepository)),
      new CreateComment(this.idGenerator, this.commentRepository),
      auditLog,
    ).execute({
      ticketId: ticket.getId(),
      ticketName: ticket.name,
      workspaceId: workspace.getId(),
      workspaceName: workspace.name,
      workspaceSlug: workspace.slug,
      userId: author.getId(),
      content: body.content,
      windowDays: workspace.reopenWindowDays,
      source: 'portal',
    });
  }

  /** The ticket, its workspace and the person a portal link belongs to; a dead link is a 404. */
  private ticketStatuses(): TicketStatusCatalog {
    return new TicketStatusCatalog(this.ticketStatusRepository, this.idGenerator);
  }

  private async resolveAccess(token: string) {
    const resolve = new ResolveTicketPortalAccess(this.portalAccessRepository, this.ticketRepository, this.workspaceRepository, this.userRepository);
    const access = await resolve.execute(token);
    if (!access) throw new EntityNotFoundError('Ticket not found');
    return access;
  }

  @Post(':slug/uploads')
  @Throttle({ default: { ttl: 60000, limit: 20 } })
  @UseInterceptors(FileInterceptor('file'))
  async stageUpload(
    @Param('slug') slug: string,
    @UploadedFile() file: Express.Multer.File,
  ): Promise<StageUploadResponse> {
    // Stays anonymous, but only for a portal that exists and is open
    const workspace = await new ResolvePortalWorkspace(this.workspaceRepository).execute(slug);
    if (!file) throw new BadRequestException('No file uploaded');

    const service = new StageAttachment(this.idGenerator, this.attachmentRepository, this.storage);
    const command = new StageUploadCommand(service);
    return command.execute({
      buffer: file.buffer,
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
      uploadedById: PORTAL_UPLOADER,
    });
  }

  /** Who a department's new tickets go to. */
  private newTicketAssignees() {
    return departmentNewTicketAssignees({ departments: this.departmentRepository, teams: this.teamRepository, teamMembers: this.teamMemberRepository, members: this.memberRepository });
  }
}
