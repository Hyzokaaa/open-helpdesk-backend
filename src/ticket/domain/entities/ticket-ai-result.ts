import { Id } from '../../../shared/domain/id';
import { TicketAiResultKind } from '../enums/ticket-ai-result-kind.enum';

interface Props {
  id: string;
  workspaceId: string;
  ticketId: string;
  /** The comment whose text it is; none for the description. */
  commentId?: string | null;
  /** Who asked for it; none for results kept from before they had an owner, which are shared. */
  userId: string | null;
  kind: TicketAiResultKind;
  /** The language code it was translated to; none for an improvement. */
  language: string | null;
  /** SHA-256 of the text it was made from: when the text changes, the result no longer applies. */
  sourceHash: string;
  result: string;
  /** Seen by every agent of the ticket, and given to whoever asks the same again; else only by its owner. */
  shared: boolean;
  createdAt?: Date | null;
}

/** A rewrite or translation the AI made of a ticket's text. Agents only, never the customer. */
export class TicketAiResult {
  readonly id: Id;
  workspaceId: string;
  ticketId: string;
  commentId: string | null;
  userId: string | null;
  kind: TicketAiResultKind;
  language: string | null;
  sourceHash: string;
  result: string;
  shared: boolean;
  createdAt: Date | null;

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.workspaceId = props.workspaceId;
    this.ticketId = props.ticketId;
    this.commentId = props.commentId ?? null;
    this.userId = props.userId;
    this.kind = props.kind;
    this.language = props.language;
    this.sourceHash = props.sourceHash;
    this.result = props.result;
    this.shared = props.shared;
    this.createdAt = props.createdAt ?? null;
  }

  getId(): string {
    return this.id.get();
  }
}
