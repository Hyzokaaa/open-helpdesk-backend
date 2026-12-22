import { Id } from '../../../shared/domain/id';
import { ParticipantRole } from '../enums/participant-role.enum';

interface Props {
  id: string;
  ticketId: string;
  teamId: string;
  role: ParticipantRole;
}

/** A team that follows a ticket or collaborates on it: its staff members do, each of them. */
export class TicketTeamParticipant {
  readonly id: Id;
  ticketId: string;
  teamId: string;
  role: ParticipantRole;

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.ticketId = props.ticketId;
    this.teamId = props.teamId;
    this.role = props.role;
  }

  getId(): string {
    return this.id.get();
  }
}
