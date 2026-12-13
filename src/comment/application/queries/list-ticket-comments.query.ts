import { EmailQuoteRepository } from '../../../ticket/domain/repositories/email-quote.repository';
import { Query } from '../../../shared/domain/query';
import { PaginatedResult } from '../../../shared/domain/paginated-result';
import { CommentRepository } from '../../domain/repositories/comment.repository';
import { EnsureTicketAccess } from '../../../ticket/domain/services/ticket-ensure-access';
import { SummarizeUsers, UserSummary } from '../../../user/domain/services/user-summarize';
import { DescribeWorkspacePeople } from '../../../workspace/domain/services/workspace-people-describe';
import { WorkspacePersonView } from '../../../workspace/domain/workspace-people';

import { CommentAutomation } from '../../domain/entities/comment';
interface Props {
  ticketId: string;
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
  page: number;
  limit: number;
}

export interface CommentListItem {
  id: string;
  content: string;
  /** Null for an automatic message, which automatedBy names. */
  authorId: string | null;
  /** The email rule that wrote it, for the team. */
  automatedBy: CommentAutomation | null;
  mentionedUserIds: string[];
  /** An internal note; only the team gets them. */
  internal: boolean;
  createdAt: Date | null;
  editedAt: Date | null;
  author?: UserSummary | null;
  /** Lines of quoted text folded under the comment (an emailed reply's quote and signature). */
  quotedLines?: number;
}

export interface CommentPage extends PaginatedResult<CommentListItem> {
  /**
   * The authors and the people mentioned on this page who are still in the workspace, by id, with role
   * and photo; their email only for the team.
   */
  people?: Record<string, WorkspacePersonView>;
}

export class ListTicketCommentsQuery
  implements Query<Props, CommentPage>
{
  constructor(
    private readonly repository: CommentRepository,
    private readonly ensureTicketAccess: EnsureTicketAccess,
    private readonly summarizeUsers?: SummarizeUsers,
    private readonly emailQuotes?: EmailQuoteRepository,
    private readonly describePeople?: DescribeWorkspacePeople,
  ) {}

  async execute(props: Props): Promise<CommentPage> {
    const { isTeam } = await this.ensureTicketAccess.viewer({
      ticketId: props.ticketId,
      userId: props.userId,
      workspaceId: props.workspaceId,
      isSystemAdmin: props.isSystemAdmin,
    });

    // Internal notes only for the team: a customer reading their ticket never gets them
    const result = await this.repository.findByTicketId(
      props.ticketId,
      props.page,
      props.limit,
      { includeInternal: isTeam },
    );

    const quotedLines = new Map(
      (this.emailQuotes ? await this.emailQuotes.findSummariesByTicketId(props.ticketId) : [])
        .filter((q) => q.commentId)
        .map((q) => [q.commentId as string, q.lineCount]),
    );

    const authors = this.summarizeUsers
      ? await this.summarizeUsers.execute(result.items.map((comment) => comment.authorId))
      : null;

    const cards = this.describePeople
      ? await this.describePeople.execute(
        props.workspaceId,
        result.items.flatMap((comment) => [comment.authorId, ...comment.mentionedUserIds]),
        { withEmail: isTeam },
      )
      : undefined;

    return {
      ...(cards && { people: cards }),
      items: result.items.map((comment) => ({
        id: comment.getId(),
        content: comment.content,
        authorId: comment.authorId,
        automatedBy: comment.automatedBy,
        mentionedUserIds: comment.mentionedUserIds,
        internal: comment.internal,
        createdAt: comment.createdAt,
        editedAt: comment.editedAt,
        ...(authors && { author: comment.authorId ? authors.get(comment.authorId) ?? null : null }),
        ...(quotedLines.has(comment.getId()) && { quotedLines: quotedLines.get(comment.getId()) }),
      })),
      total: result.total,
      page: result.page,
      limit: result.limit,
    };
  }
}
