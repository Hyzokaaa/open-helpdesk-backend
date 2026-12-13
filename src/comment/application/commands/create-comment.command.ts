import { IsWorkspaceTeamMember } from '../../../workspace/domain/services/workspace-is-team-member';
import { TicketDiscardReason } from '../../../ticket/domain/enums/ticket-discard-reason.enum';
import { EventPublisher } from '../../../shared/domain/event-publisher';
import { AccessDeniedError, EntityNotFoundError } from '../../../shared/domain/errors';
import { Command } from '../../../shared/domain/command';
import { CreateComment } from '../../domain/services/comment-create';
import { ExtractMentions } from '../../domain/services/comment-extract-mentions';
import { TicketRepository } from '../../../ticket/domain/repositories/ticket.repository';
import { EnsureTicketAccess } from '../../../ticket/domain/services/ticket-ensure-access';
import { WorkspaceRepository } from '../../../workspace/domain/repositories/workspace.repository';
import { UserRepository } from '../../../user/domain/repositories/user.repository';
import { NewCommentEvent } from '../../../email/domain/events';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { FollowTicket } from '../../../ticket/domain/services/ticket-follow';
import { ticketReferenceOf } from '../../../ticket/domain/ticket-reference';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../workspace/domain/permissions';
import { ClaimStagedAttachments } from '../../../attachment/domain/services/attachment-claim-staged';
import { commentPreview } from '../../domain/comment-preview';
import { ensureOpenForReply } from '../../../ticket/domain/ticket-closed-reply';
import { DomainError } from '../../../shared/domain/errors';
import { RecordTicketReplyCommand } from '../../../ticket/application/commands/record-ticket-reply.command';
import { ChangeStatusResponse, ChangeTicketStatusCommand, ChangeTicketStatusProps } from '../../../ticket/application/commands/change-ticket-status.command';

interface Props {
  content: string;
  ticketId: string;
  authorId: string;
  workspaceSlug: string;
  isSystemAdmin: boolean;
  /** Set when the action came through the public API, with the key that made it. */
  apiKeyId?: string;
  /** Files uploaded beforehand (POST /uploads) that belong to this comment. */
  uploadTokens?: string[];
  /** Sent as this status: the ticket moves to it once the comment is in. Left out, it stays as it is. */
  statusId?: string;
  /** Why, when statusId is a discarded status. */
  discardReason?: TicketDiscardReason;
  /** An internal note: only someone on the team writes one, and the customer side never reads it. */
  internal?: boolean;
}

/** What a comment needs to take files uploaded beforehand. */
export interface CommentAttachments {
  ensurePermission: EnsureWorkspacePermission;
  claim: ClaimStagedAttachments;
}

export interface CreateCommentResponse {
  id: string;
  content: string;
  ticketId: string;
  authorId: string;
  internal: boolean;
  /** The status change it was sent with. */
  status?: ChangeStatusResponse;
  /** Why the status did not change, when it was refused after the comment went in (somebody moved it meanwhile). */
  statusError?: string;
}

export class CreateCommentCommand implements Command<Props, CreateCommentResponse> {
  constructor(
    private readonly createComment: CreateComment,
    private readonly ensureTicketAccess: EnsureTicketAccess,
    private readonly ticketRepository: TicketRepository,
    private readonly workspaceRepository: WorkspaceRepository,
    private readonly userRepository: UserRepository,
    private readonly eventPublisher: EventPublisher,
    private readonly createAuditLog: CreateAuditLogEntry,
    private readonly followTicket?: FollowTicket,
    private readonly attachments?: CommentAttachments,
    /** Moves the ticket when the comment is sent as a status; left out, no comment can be. */
    private readonly sendAs?: ChangeTicketStatusCommand,
    /** Records the team's first response, and takes a ticket waiting on the customer back to work when they answer. */
    private readonly recordReply?: RecordTicketReplyCommand,
    /** Tells agents apart: a note makes only the agents it mentions follow the ticket. Left out, a note makes nobody follow it. */
    private readonly isTeamMember?: IsWorkspaceTeamMember,
  ) {}

  async execute(props: Props): Promise<CreateCommentResponse> {
    const workspace = await this.workspaceRepository.findBySlug(props.workspaceSlug);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');

    await this.ensureTicketAccess.ensureCanContribute({
      ticketId: props.ticketId,
      userId: props.authorId,
      workspaceId: workspace.getId(),
      isSystemAdmin: props.isSystemAdmin,
    });
    const internal = props.internal === true;
    if (internal) {
      // A customer who can write on their ticket still cannot hide anything from themselves
      const { isTeam } = await this.ensureTicketAccess.viewer({ ticketId: props.ticketId, userId: props.authorId, workspaceId: workspace.getId(), isSystemAdmin: props.isSystemAdmin });
      if (!isTeam) throw new AccessDeniedError('Only agents write internal notes');
    }
    const ticket = await this.ticketRepository.findById(props.ticketId);
    if (!ticket) throw new EntityNotFoundError('Ticket not found');
    // From the app and the API alike: a closed ticket is reopened before anyone writes on it
    ensureOpenForReply(ticket);

    const uploadTokens = props.uploadTokens ?? [];
    if (uploadTokens.length > 0) {
      // Checked before the comment exists, so a refused upload leaves no comment behind
      if (!this.attachments) throw new Error('This comment cannot take attachments');
      await this.attachments.ensurePermission.execute({
        workspaceId: workspace.getId(),
        userId: props.authorId,
        permission: PERMISSIONS.ATTACHMENT_UPLOAD,
        isSystemAdmin: props.isSystemAdmin,
      });
    }

    // Sent as a status: checked before the comment exists, so a refused status leaves no comment
    // behind. Its own status is no change at all.
    const statusChange: ChangeTicketStatusProps | null = props.statusId && props.statusId !== ticket.statusId
      ? {
        ticketId: props.ticketId,
        statusId: props.statusId,
        workspaceId: workspace.getId(),
        workspaceName: workspace.name,
        workspaceSlug: workspace.slug,
        userId: props.authorId,
        isSystemAdmin: props.isSystemAdmin,
        apiKeyId: props.apiKeyId,
        ...(props.discardReason && { discardReason: props.discardReason }),
      }
      : null;
    if (statusChange) {
      if (!this.sendAs) throw new Error('This comment cannot change the status');
      await this.sendAs.check(statusChange);
    }

    const extractMentions = new ExtractMentions();
    const mentionedUserIds = extractMentions.execute(props.content);

    const comment = await this.createComment.execute({
      content: props.content,
      ticketId: props.ticketId,
      authorId: props.authorId,
      mentionedUserIds,
      internal,
    });

    if (uploadTokens.length > 0 && this.attachments) {
      await this.attachments.claim.execute({
        tokens: uploadTokens,
        ticketId: props.ticketId,
        uploadedById: props.authorId,
        commentId: comment.getId(),
      });
    }

    // Whoever joins the conversation follows it, so the answer to their comment reaches them
    // even when the ticket is not assigned to them
    const source = props.apiKeyId ? 'api' : 'ui';
    if (this.followTicket && props.authorId !== ticket.reporterId && props.authorId !== ticket.assigneeId) {
      await this.followTicket.execute({ ticketId: props.ticketId, workspaceId: workspace.getId(), userId: props.authorId, actorId: props.authorId, reason: 'comment', source });
    }

    const author = await this.userRepository.findById(props.authorId);

    // A note is not an answer: no first response, and a ticket waiting on the customer stays waiting
    if (!internal) await this.recordReply?.execute({
      ticketId: props.ticketId,
      authorId: props.authorId,
      workspaceName: workspace.name,
      workspaceSlug: workspace.slug,
      source,
    });

    if (author) {

      const event: NewCommentEvent = {
        ticketId: props.ticketId,
        ticketName: ticket.name,
        ticketNumber: ticketReferenceOf(ticket),
        commentId: comment.getId(),
        authorId: props.authorId,
        authorName: `${author.firstName} ${author.lastName}`,
        commentContent: props.content,
        assigneeId: ticket.assigneeId,
        mentionedUserIds,
        workspaceId: workspace.getId(),
        workspaceName: workspace.name,
        workspaceSlug: workspace.slug,
        mailboxId: ticket.mailboxId,
        ...(internal && { internal: true }),
      };
      this.eventPublisher.emit('comment.created', event);

      // A customer mentioned in a note is not told of it, nor made to follow a ticket for something they cannot see
      const followers = internal
        ? await this.agentsAmong(mentionedUserIds, workspace.getId())
        : mentionedUserIds;
      if (this.followTicket && followers.length > 0) {
        for (const userId of followers) {
          await this.followTicket.execute({ ticketId: props.ticketId, workspaceId: workspace.getId(), userId, actorId: props.authorId, reason: 'mention', source });
        }
      }
    }

    await this.createAuditLog.execute({
      action: AuditAction.COMMENT_CREATED,
      category: AuditCategory.TICKET,
      level: AuditLevel.INFO,
      source,
      entityType: 'ticket',
      entityId: props.ticketId,
      userId: props.authorId,
      workspaceId: workspace.getId(),
      metadata: { ...(props.apiKeyId ? { apiKeyId: props.apiKeyId } : {}), ticketName: ticket.name, commentId: comment.getId(), content: commentPreview(props.content), ...(internal && { internal: true }), ...(uploadTokens.length > 0 ? { attachmentsClaimed: uploadTokens.length } : {}) },
    });

    // The reply goes first and the status after it, as somebody doing both by hand would
    let status: ChangeStatusResponse | undefined;
    let statusError: string | undefined;
    if (statusChange && this.sendAs) {
      try {
        status = await this.sendAs.execute(statusChange);
      } catch (error) {
        // Checked above, so only a change made meanwhile gets here: the comment stays, and says so
        if (!(error instanceof DomainError)) throw error;
        statusError = error.message;
      }
    }

    return {
      id: comment.getId(),
      content: comment.content,
      ticketId: comment.ticketId,
      authorId: props.authorId,
      internal,
      ...(status && { status }),
      ...(statusError && { statusError }),
    };
  }

  private async agentsAmong(userIds: string[], workspaceId: string): Promise<string[]> {
    if (!this.isTeamMember) return [];
    const agents: string[] = [];
    for (const userId of userIds) {
      if (await this.isTeamMember.execute({ workspaceId, userId })) agents.push(userId);
    }
    return agents;
  }
}
