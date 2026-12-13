import { PaginatedResult } from '../../../shared/domain/paginated-result';
import { Comment } from '../entities/comment';

export interface CommentRepository {
  create(comment: Comment): Promise<void>;
  findById(id: string): Promise<Comment | null>;
  /**
   * A ticket's comments, oldest first. Internal notes are left out unless asked for: only a caller
   * that knows the reader is on the team passes `includeInternal`.
   */
  findByTicketId(
    ticketId: string,
    page: number,
    limit: number,
    options?: { includeInternal?: boolean },
  ): Promise<PaginatedResult<Comment>>;
  /** The ids of a ticket's internal notes: their files stay out of the customer side too. */
  findInternalIds(ticketId: string): Promise<string[]>;
  update(comment: Comment): Promise<void>;
  /** Whether this person commented on the ticket between the two moments (a closing comment). */
  hasCommentBy(ticketId: string, authorId: string, from: Date, to: Date): Promise<boolean>;
}
