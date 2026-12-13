import { CommentRepository } from '../../../comment/domain/repositories/comment.repository';
import { Query } from '../../../shared/domain/query';
import { EntityNotFoundError } from '../../../shared/domain/errors';
import { EnsureTicketAccess } from '../../domain/services/ticket-ensure-access';
import { EmailQuoteRepository } from '../../domain/repositories/email-quote.repository';

interface Props {
  ticketId: string;
  /** The comment it is folded under, or null for the ticket's description. */
  commentId: string | null;
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
}

export interface EmailQuoteResponse {
  content: string;
  lineCount: number;
}

/** The quoted text folded under a comment or the description; whoever sees the ticket sees it, but a note's only the agents. */
export class GetEmailQuoteQuery implements Query<Props, EmailQuoteResponse> {
  constructor(
    private readonly ensureTicketAccess: EnsureTicketAccess,
    private readonly repository: EmailQuoteRepository,
    /** Tells notes apart: what an agent's emailed note quotes is as hidden from the customer as the note. Left out, a customer gets no quote of a comment. */
    private readonly comments?: CommentRepository,
  ) {}

  async execute(props: Props): Promise<EmailQuoteResponse> {
    const { isTeam } = await this.ensureTicketAccess.viewer({
      ticketId: props.ticketId,
      workspaceId: props.workspaceId,
      userId: props.userId,
      isSystemAdmin: props.isSystemAdmin,
    });
    if (props.commentId && !isTeam) {
      const comment = this.comments ? await this.comments.findById(props.commentId) : null;
      if (!comment || comment.internal) throw new EntityNotFoundError('Quoted text not found');
    }
    const quote = await this.repository.findByTicketAndComment(props.ticketId, props.commentId);
    if (!quote) throw new EntityNotFoundError('Quoted text not found');
    return { content: quote.content, lineCount: quote.lineCount() };
  }
}
