import { TicketOpenMode } from '../enums/ticket-open-mode.enum';

interface Props {
  id: string;
  ticketOpenMode: TicketOpenMode | null;
}

/**
 * How the installation's app behaves for everyone, unless a workspace or a person chooses
 * otherwise: for now, where tickets open. Null keeps the default.
 */
export class SystemInterfaceSettings {
  id: string;
  ticketOpenMode: TicketOpenMode | null;

  constructor(props: Props) {
    this.id = props.id;
    this.ticketOpenMode = props.ticketOpenMode ?? null;
  }
}
