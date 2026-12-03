import { Id } from '../../../shared/domain/id';

interface Props {
  id: string;
  userId: string;
  type: string;
  title: string;
  ticketId: string | null;
  /** The slug the workspace had when it was created; reads give the current one, found by `workspaceId`. */
  workspaceSlug: string;
  /** The workspace it is about; null for one about the installation (or written before 1.41). */
  workspaceId?: string | null;
  /** Where opening it takes you, for a notice that is not about a ticket. */
  link?: string | null;
  isRead: boolean;
  createdAt?: Date;
}

export class Notification {
  readonly id: Id;
  userId: string;
  type: string;
  title: string;
  ticketId: string | null;
  workspaceSlug: string;
  workspaceId: string | null;
  link: string | null;
  isRead: boolean;
  createdAt?: Date;

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.userId = props.userId;
    this.type = props.type;
    this.title = props.title;
    this.ticketId = props.ticketId;
    this.workspaceSlug = props.workspaceSlug;
    this.workspaceId = props.workspaceId ?? null;
    this.link = props.link ?? null;
    this.isRead = props.isRead;
    this.createdAt = props.createdAt;
  }

  getId(): string {
    return this.id.get();
  }
}
