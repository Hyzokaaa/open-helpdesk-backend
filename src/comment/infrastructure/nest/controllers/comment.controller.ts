import { ResolveAssigneePeople } from '../../../../ticket/domain/services/ticket-assignee-people-resolve';
import { TicketTeamParticipate } from '../../../../ticket/domain/services/ticket-team-participate';
import { TypeOrmTeamRepository } from '../../../../team/infrastructure/typeorm/repositories/typeorm-team.repository';
import { TypeOrmTeamMemberRepository } from '../../../../team/infrastructure/typeorm/repositories/typeorm-team-member.repository';
import { TypeOrmTicketTeamParticipantRepository } from '../../../../ticket/infrastructure/typeorm/repositories/typeorm-ticket-team-participant.repository';
import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { NestEventPublisher } from "../../../../shared/infrastructure/nest-event-publisher";
import { CurrentUser } from "../../../../shared/nest/decorators/current-user.decorator";
import { AuthUser } from "../../../../shared/nest/strategies/jwt.strategy";
import { UlidGenerator } from "../../../../shared/infrastructure/ulid-generator";
import { PaginationDto } from "../../../../shared/nest/dto/pagination.dto";
import { CreateComment } from "../../../domain/services/comment-create";
import { EditComment } from "../../../domain/services/comment-edit";
import { CreateCommentCommand } from "../../../application/commands/create-comment.command";
import { EditCommentCommand } from "../../../application/commands/edit-comment.command";
import { ListTicketCommentsQuery } from "../../../application/queries/list-ticket-comments.query";
import { GetCommentHistoryQuery } from "../../../application/queries/get-comment-history.query";
import { EntityNotFoundError } from "../../../../shared/domain/errors";
import { TypeOrmCommentRepository } from "../../typeorm/repositories/typeorm-comment.repository";
import { TypeOrmCommentEditRepository } from "../../typeorm/repositories/typeorm-comment-edit.repository";
import { TypeOrmTicketRepository } from "../../../../ticket/infrastructure/typeorm/repositories/typeorm-ticket.repository";
import { TypeOrmWorkspaceRepository } from "../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace.repository";
import { STORAGE_SERVICE } from "../../../../shared/shared.module";
import { StorageService } from "../../../../shared/domain/storage-service";
import { DescribeWorkspacePeople } from "../../../../workspace/domain/services/workspace-people-describe";
import { TypeOrmWorkspaceMemberRepository } from "../../../../workspace/infrastructure/typeorm/repositories/typeorm-workspace-member.repository";
import { EnsureWorkspacePermission } from "../../../../workspace/domain/services/workspace-ensure-permission";
import { TypeOrmUserRepository } from "../../../../user/infrastructure/typeorm/repositories/typeorm-user.repository";
import { SummarizeUsers } from "../../../../user/domain/services/user-summarize";
import { TypeOrmAuditLogRepository } from "../../../../audit-log/infrastructure/typeorm/repositories/typeorm-audit-log.repository";
import { CreateAuditLogEntry } from "../../../../audit-log/domain/services/audit-log-create";
import { AddTicketParticipant } from "../../../../ticket/domain/services/ticket-add-participant";
import { FollowTicket } from "../../../../ticket/domain/services/ticket-follow";
import { EnsureTicketAccess } from "../../../../ticket/domain/services/ticket-ensure-access";
import { TypeOrmTicketParticipantRepository } from "../../../../ticket/infrastructure/typeorm/repositories/typeorm-ticket-participant.repository";
import { TypeOrmEmailQuoteRepository } from "../../../../ticket/infrastructure/typeorm/repositories/typeorm-email-quote.repository";
import { GetEmailQuoteQuery } from "../../../../ticket/application/queries/get-email-quote.query";
import { CreateCommentRequest } from "../dto/create-comment.request";
import { TypeOrmAttachmentRepository } from "../../../../attachment/infrastructure/typeorm/repositories/typeorm-attachment.repository";
import { ClaimStagedAttachments } from "../../../../attachment/domain/services/attachment-claim-staged";
import { TypeOrmWorkspaceTicketStatusRepository } from "../../../../ticket-status/infrastructure/typeorm/repositories/typeorm-workspace-ticket-status.repository";
import { TicketStatusCatalog } from "../../../../ticket-status/domain/ticket-status-catalog";
import { ChangeTicketStatus } from "../../../../ticket/domain/services/ticket-change-status";
import { ChangeTicketStatusCommand } from "../../../../ticket/application/commands/change-ticket-status.command";
import { EnsureTicketAssignee } from "../../../../ticket/domain/services/ticket-ensure-assignee";
import { userAuditLabel } from "../../../../user/domain/user-audit-label";
import { RecordTicketReplyCommand } from "../../../../ticket/application/commands/record-ticket-reply.command";
import { RecordTicketReply } from "../../../../ticket/domain/services/ticket-record-reply";
import { IsWorkspaceTeamMember } from "../../../../workspace/domain/services/workspace-is-team-member";

@Controller("workspaces/:slug/tickets/:ticketId/comments")
export class CommentController {
  constructor(
    @Inject() private readonly commentRepository: TypeOrmCommentRepository,
    @Inject() private readonly ticketRepository: TypeOrmTicketRepository,
    @Inject() private readonly workspaceRepository: TypeOrmWorkspaceRepository,
    @Inject() private readonly userRepository: TypeOrmUserRepository,
    @Inject() private readonly idGenerator: UlidGenerator,
    @Inject() private readonly eventPublisher: NestEventPublisher,
    @Inject() private readonly auditLogRepository: TypeOrmAuditLogRepository,
    @Inject() private readonly participantRepository: TypeOrmTicketParticipantRepository,
    @Inject() private readonly emailQuoteRepository: TypeOrmEmailQuoteRepository,
    @Inject() private readonly memberRepository: TypeOrmWorkspaceMemberRepository,
    @Inject() private readonly commentEditRepository: TypeOrmCommentEditRepository,
    @Inject() private readonly attachmentRepository: TypeOrmAttachmentRepository,
    @Inject() private readonly ticketStatusRepository: TypeOrmWorkspaceTicketStatusRepository,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    @Inject() private readonly ticketTeamParticipantRepository: TypeOrmTicketTeamParticipantRepository,
    @Inject() private readonly teamRepository: TypeOrmTeamRepository,
    @Inject() private readonly teamMemberRepository: TypeOrmTeamMemberRepository,
  ) {}

  @Post()
  async create(
    @Param("slug") slug: string,
    @Param("ticketId") ticketId: string,
    @Body() body: CreateCommentRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const service = new CreateComment(this.idGenerator, this.commentRepository);
    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    const followTicket = new FollowTicket(new AddTicketParticipant(this.idGenerator, this.participantRepository), auditLog, this.userRepository, this.participantRepository);
    const command = new CreateCommentCommand(
      service,
      this.createEnsureTicketAccess(),
      this.ticketRepository,
      this.workspaceRepository,
      this.userRepository,
      this.eventPublisher,
      auditLog,
      followTicket,
      {
        ensurePermission: new EnsureWorkspacePermission(this.memberRepository),
        claim: new ClaimStagedAttachments(this.attachmentRepository),
      },
      this.createSendAs(auditLog),
      this.createRecordReply(auditLog),
      new IsWorkspaceTeamMember(this.memberRepository, this.userRepository),
      {
        participate: new TicketTeamParticipate(this.idGenerator, this.ticketTeamParticipantRepository, this.teamRepository, auditLog),
        people: new ResolveAssigneePeople(this.teamMemberRepository, this.memberRepository),
      },
    );
    return command.execute({
      content: body.content,
      ticketId,
      authorId: user.userId,
      workspaceSlug: slug,
      isSystemAdmin: user.isSystemAdmin,
      uploadTokens: body.uploadTokens,
      statusId: body.statusId,
      discardReason: body.discardReason,
      internal: body.internal,
    });
  }

  @Get()
  async list(
    @Param("slug") slug: string,
    @Param("ticketId") ticketId: string,
    @Query() pagination: PaginationDto,
    @CurrentUser() user: AuthUser,
  ) {
    const workspace = await this.resolveWorkspace(slug);
    const query = new ListTicketCommentsQuery(this.commentRepository, this.createEnsureTicketAccess(), new SummarizeUsers(this.userRepository), this.emailQuoteRepository, new DescribeWorkspacePeople(this.memberRepository, this.storage));
    return query.execute({
      ticketId,
      workspaceId: workspace.getId(),
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
      page: pagination.page,
      limit: pagination.limit,
    });
  }

  @Patch(":commentId")
  async edit(
    @Param("slug") slug: string,
    @Param("ticketId") ticketId: string,
    @Param("commentId") commentId: string,
    @Body() body: CreateCommentRequest,
    @CurrentUser() user: AuthUser,
  ) {
    const workspace = await this.resolveWorkspace(slug);
    const service = new EditComment(this.idGenerator, this.commentRepository, this.commentEditRepository);
    const auditLog = new CreateAuditLogEntry(this.idGenerator, this.auditLogRepository);
    const command = new EditCommentCommand(service, this.createEnsureTicketAccess(), auditLog);
    return command.execute({
      commentId,
      content: body.content,
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
      workspaceId: workspace.getId(),
      ticketId,
    });
  }

  /** The quoted message and signature an emailed reply carried, folded under its comment. */
  @Get(":commentId/quoted-text")
  async quotedText(
    @Param("slug") slug: string,
    @Param("ticketId") ticketId: string,
    @Param("commentId") commentId: string,
    @CurrentUser() user: AuthUser,
  ) {
    const workspace = await this.resolveWorkspace(slug);
    const query = new GetEmailQuoteQuery(this.createEnsureTicketAccess(), this.emailQuoteRepository, this.commentRepository);
    return query.execute({ ticketId, commentId, workspaceId: workspace.getId(), userId: user.userId, isSystemAdmin: user.isSystemAdmin });
  }

  @Get(":commentId/history")
  async history(
    @Param("slug") slug: string,
    @Param("ticketId") ticketId: string,
    @Param("commentId") commentId: string,
    @CurrentUser() user: AuthUser,
  ) {
    const workspace = await this.resolveWorkspace(slug);
    const query = new GetCommentHistoryQuery(
      this.commentRepository,
      this.createEnsureTicketAccess(),
      this.commentEditRepository,
    );
    return query.execute({
      commentId,
      ticketId,
      workspaceId: workspace.getId(),
      userId: user.userId,
      isSystemAdmin: user.isSystemAdmin,
    });
  }

  /** What a reply does to its ticket: the team's first response, or a waiting ticket back to work. */
  private createRecordReply(auditLog: CreateAuditLogEntry): RecordTicketReplyCommand {
    return new RecordTicketReplyCommand(
      new RecordTicketReply(this.ticketRepository, new IsWorkspaceTeamMember(this.memberRepository, this.userRepository), new TicketStatusCatalog(this.ticketStatusRepository, this.idGenerator)),
      this.eventPublisher,
      auditLog,
    );
  }

  /** Moves the ticket when a comment is sent as a status, as PATCH /tickets/:id/status would. */
  private createSendAs(auditLog: CreateAuditLogEntry): ChangeTicketStatusCommand {
    return new ChangeTicketStatusCommand(
      new ChangeTicketStatus(this.ticketRepository, new TicketStatusCatalog(this.ticketStatusRepository, this.idGenerator)),
      this.ticketRepository,
      new EnsureWorkspacePermission(this.memberRepository),
      this.eventPublisher,
      auditLog,
      new EnsureTicketAssignee(this.memberRepository),
      userAuditLabel(this.userRepository),
    );
  }

  private createEnsureTicketAccess() {
    const ensurePermission = new EnsureWorkspacePermission(this.memberRepository);
    return new EnsureTicketAccess(this.ticketRepository, ensurePermission, this.participantRepository, this.ticketTeamParticipantRepository);
  }

  private async resolveWorkspace(slug: string) {
    const workspace = await this.workspaceRepository.findBySlug(slug);
    if (!workspace) throw new EntityNotFoundError("Workspace not found");
    return workspace;
  }
}
