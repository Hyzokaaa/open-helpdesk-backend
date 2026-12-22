import { directAgentIds } from '../../../ticket/domain/ticket-assignees';
import { Query } from '../../../shared/domain/query';
import { EntityNotFoundError } from '../../../shared/domain/errors';
import { TicketRepository } from '../../../ticket/domain/repositories/ticket.repository';
import { CommentRepository } from '../../../comment/domain/repositories/comment.repository';
import { AttachmentRepository } from '../../../attachment/domain/repositories/attachment.repository';
import { SummarizeUsers, UserSummary } from '../../../user/domain/services/user-summarize';
import { ticketReferenceOf } from '../../../ticket/domain/ticket-reference';
import { DeletedItemKind } from '../../domain/enums/deleted-item-kind.enum';
import { DeletedItemsRepository } from '../../domain/repositories/deleted-items.repository';

/** More than any real conversation: a deleted ticket is read whole, never page by page. */
const MAX_COMMENTS = 1000;

export interface DeletedTicketResponse {
  id: string;
  reference: string;
  name: string;
  description: string;
  status: string;
  priority: string;
  createdAt: string | null;
  deletedAt: string;
  deletedBy: UserSummary | null;
  reporter: UserSummary | null;
  assignees: UserSummary[];
  workspace: { id: string; name: string; slug: string };
  comments: { id: string; content: string; author: UserSummary | null; createdAt: string | null }[];
  attachments: { id: string; originalName: string; mimeType: string; size: number; commentId: string | null }[];
}

/** A deleted ticket as it was, to read before restoring it: nothing on it can change. */
export class GetDeletedTicketQuery implements Query<{ ticketId: string }, DeletedTicketResponse> {
  constructor(
    private readonly deletedItems: DeletedItemsRepository,
    private readonly tickets: TicketRepository,
    private readonly comments: CommentRepository,
    private readonly attachments: AttachmentRepository,
    private readonly summarizeUsers: SummarizeUsers,
  ) {}

  async execute(props: { ticketId: string }): Promise<DeletedTicketResponse> {
    const item = await this.deletedItems.findById(DeletedItemKind.TICKET, props.ticketId);
    const ticket = item && (await this.tickets.findByIdIncludingDeleted(props.ticketId));
    if (!item || !ticket) throw new EntityNotFoundError('Deleted ticket not found');

    // For installation administrators: the internal notes too, marked as such
    const comments = (await this.comments.findByTicketId(ticket.getId(), 1, MAX_COMMENTS, { includeInternal: true })).items;
    const attachments = (await this.attachments.findByTicketId(ticket.getId())).filter((a) => !a.stagedAt);
    const deletedBy = (await this.deletedItems.deletedBy(DeletedItemKind.TICKET, [ticket.getId()])).get(ticket.getId());
    const users = await this.summarizeUsers.execute([ticket.reporterId, ...directAgentIds(ticket), deletedBy, ...comments.map((c) => c.authorId)]);
    const user = (id: string | null | undefined) => (id && users.get(id)) || null;

    return {
      id: ticket.getId(),
      reference: ticketReferenceOf({ reference: ticket.reference ?? null, ticketNumber: ticket.ticketNumber ?? 0 }),
      name: ticket.name,
      description: ticket.description,
      status: ticket.status,
      priority: ticket.priority,
      createdAt: ticket.createdAt?.toISOString() ?? null,
      deletedAt: item.deletedAt.toISOString(),
      deletedBy: user(deletedBy),
      reporter: user(ticket.reporterId),
      /** The agents it was assigned to directly (its teams are not shown here). */
      assignees: directAgentIds(ticket).map(user).filter((u): u is UserSummary => !!u),
      workspace: { id: item.workspaceId, name: item.workspaceName, slug: item.workspaceSlug },
      comments: comments
        .slice()
        .sort((a, b) => (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0))
        .map((c) => ({ id: c.getId(), content: c.content, author: user(c.authorId), internal: c.internal, createdAt: c.createdAt?.toISOString() ?? null })),
      attachments: attachments.map((a) => ({ id: a.getId(), originalName: a.originalName, mimeType: a.mimeType, size: a.size, commentId: a.commentId })),
    };
  }
}
