import { TicketAssignee } from '../../../ticket/domain/ticket-assignees';
import { Id } from '../../../shared/domain/id';

interface Props {
  id: string;
  name: string;
  description: string | null;
  workspaceId: string;
  /** Who its new tickets are assigned to; none leaves them in the queue. */
  newTicketAssignees?: TicketAssignee[];
}

export class Department {
  readonly id: Id;
  name: string;
  description: string | null;
  workspaceId: string;
  /** Who its new tickets are assigned to (agents and teams); empty leaves them in the queue. */
  newTicketAssignees: TicketAssignee[];

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.name = props.name;
    this.description = props.description;
    this.workspaceId = props.workspaceId;
    this.newTicketAssignees = props.newTicketAssignees ?? [];
  }

  getId(): string {
    return this.id.get();
  }
}
