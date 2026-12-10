import { Id } from '../../../shared/domain/id';

/** What wrote a comment nobody wrote: an email rule, named as it was then. */
export interface CommentAutomation {
  ruleId: string;
  ruleName: string;
}

interface Props {
  id: string;
  content: string;
  ticketId: string;
  /** Null for an automatic message (see automatedBy): the workspace speaks, not a person. */
  authorId: string | null;
  automatedBy?: CommentAutomation | null;
  mentionedUserIds?: string[];
  createdAt?: Date | null;
  editedAt?: Date | null;
}

export class Comment {
  readonly id: Id;
  content: string;
  ticketId: string;
  authorId: string | null;
  automatedBy: CommentAutomation | null;
  mentionedUserIds: string[];
  createdAt: Date | null;
  editedAt: Date | null;

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.content = props.content;
    this.ticketId = props.ticketId;
    this.authorId = props.authorId;
    this.automatedBy = props.automatedBy ?? null;
    this.mentionedUserIds = props.mentionedUserIds ?? [];
    this.createdAt = props.createdAt ?? null;
    this.editedAt = props.editedAt ?? null;
  }

  getId(): string {
    return this.id.get();
  }
}
