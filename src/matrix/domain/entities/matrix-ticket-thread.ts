import { Id } from '../../../shared/domain/id';

interface Props {
  id: string;
  ticketId: string;
  /** The Matrix room ID (!…). */
  roomId: string;
  /** The ticket's first notice in the room, which its later notices reply to. */
  rootEventId: string;
}

/**
 * A ticket's first notice in a room. Named after the threads notices used to go in (the table
 * keeps the name); since 1.43 later notices are plain replies to it, so they notify.
 */
export class MatrixTicketThread {
  readonly id: Id;
  ticketId: string;
  roomId: string;
  rootEventId: string;

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.ticketId = props.ticketId;
    this.roomId = props.roomId;
    this.rootEventId = props.rootEventId;
  }

  getId(): string {
    return this.id.get();
  }
}
