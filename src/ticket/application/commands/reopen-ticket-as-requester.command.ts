import { Command } from '../../../shared/domain/command';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { CreateComment } from '../../../comment/domain/services/comment-create';
import { commentPreview } from '../../../comment/domain/comment-preview';
import { textToHtml } from '../../../shared/domain/text-to-html';
import { TicketReopenReason } from '../../domain/enums/ticket-reopen-reason.enum';
import { ReopenTicketCommand } from './reopen-ticket.command';

interface Props {
  ticketId: string;
  ticketName: string;
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  /** The requester. */
  userId: string;
  /** What is still wrong: the reason, and their reply. */
  content: string;
  /** The workspace's window for the customer side, in days. */
  windowDays?: number;
  /** Where they said it: the portal, or the dashboard (an agent who asked for the ticket). */
  source: 'portal' | 'ui';
}

/**
 * The requester says it is not solved: the ticket is reopened with their message as the reason,
 * within the workspace's window, and the message is published as their reply. The reopen already
 * tells the team, with this message, so the reply brings no comment notification on top. The
 * same from the portal and from the dashboard, where an agent who asked for the ticket sees it
 * as its requester.
 */
export class ReopenTicketAsRequesterCommand implements Command<Props, { status: string }> {
  constructor(
    private readonly reopenTicket: ReopenTicketCommand,
    private readonly createComment: CreateComment,
    private readonly createAuditLog: CreateAuditLogEntry,
  ) {}

  async execute(props: Props): Promise<{ status: string }> {
    // Reopened first: outside the window, or not the requester, nothing is written
    const result = await this.reopenTicket.execute({
      ticketId: props.ticketId,
      reason: TicketReopenReason.REQUESTER,
      note: props.content,
      workspaceId: props.workspaceId,
      workspaceName: props.workspaceName,
      workspaceSlug: props.workspaceSlug,
      userId: props.userId,
      isSystemAdmin: false,
      byRequester: true,
      windowDays: props.windowDays,
    });

    const comment = await this.createComment.execute({
      content: textToHtml(props.content),
      ticketId: props.ticketId,
      authorId: props.userId,
    });
    await this.createAuditLog.execute({
      action: props.source === 'portal' ? AuditAction.PORTAL_COMMENT_CREATED : AuditAction.COMMENT_CREATED,
      category: AuditCategory.TICKET,
      level: AuditLevel.INFO,
      source: props.source,
      entityType: 'ticket',
      entityId: props.ticketId,
      userId: props.userId,
      workspaceId: props.workspaceId,
      metadata: { ticketId: props.ticketId, commentId: comment.getId(), ticketName: props.ticketName, content: commentPreview(comment.content) },
    });

    return { status: result.status };
  }
}
