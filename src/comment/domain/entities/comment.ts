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
  /** An internal note: only the team of the ticket reads it, the customer side never. */
  internal?: boolean;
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
  /** An internal note: only members with access to the ticket read it, never a customer. It never turns into a reply. */
  readonly internal: boolean;
  createdAt: Date | null;
  editedAt: Date | null;

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.content = props.content;
    this.ticketId = props.ticketId;
    this.authorId = props.authorId;
    this.automatedBy = props.automatedBy ?? null;
    this.mentionedUserIds = props.mentionedUserIds ?? [];
    this.internal = props.internal ?? false;
    this.createdAt = props.createdAt ?? null;
    this.editedAt = props.editedAt ?? null;
  }

  getId(): string {
    return this.id.get();
  }
}
