import { IdGenerator } from '../../../shared/domain/id-generator';
import { sanitizeHtml } from '../../../shared/domain/sanitize-html';
import { DomainValidationError } from '../../../shared/domain/errors';
import { Comment, CommentAutomation } from '../entities/comment';
import { CommentRepository } from '../repositories/comment.repository';

interface CreateCommentProps {
  content: string;
  ticketId: string;
  /** Null only for an automatic message, which then names what wrote it. */
  authorId: string | null;
  automatedBy?: CommentAutomation;
  mentionedUserIds?: string[];
  /** An internal note, for the team only. */
  internal?: boolean;
}

export class CreateComment {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: CommentRepository,
  ) {}

  async execute(props: CreateCommentProps): Promise<Comment> {
    // Somebody wrote it, or something did: never neither, never both
    if (!props.authorId === !props.automatedBy) throw new DomainValidationError('A comment has an author or is an automatic message');
    const comment = new Comment({
      id: this.idGenerator.create(),
      content: sanitizeHtml(props.content),
      ticketId: props.ticketId,
      authorId: props.authorId,
      automatedBy: props.automatedBy ?? null,
      mentionedUserIds: props.mentionedUserIds,
      internal: props.internal ?? false,
    });

    await this.repository.create(comment);
    return comment;
  }
}
