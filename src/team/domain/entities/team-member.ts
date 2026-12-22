import { Id } from '../../../shared/domain/id';

interface Props {
  id: string;
  teamId: string;
  userId: string;
}

export class TeamMember {
  readonly id: Id;
  teamId: string;
  userId: string;

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.teamId = props.teamId;
    this.userId = props.userId;
  }

  getId(): string {
    return this.id.get();
  }
}
