import { EntityNotFoundError } from '../../../shared/domain/errors';
import { Ticket } from '../entities/ticket';
import { TicketRepository } from '../repositories/ticket.repository';
import { CustomerNotices, parseCustomerChannels, parseMutedNotices } from '../customer-notices';

interface Props {
  ticketId: string;
  workspaceId: string;
  /** `'all'` or the kinds to mute; anything else is refused. */
  muted: unknown;
  /** The ways that are off for every kind (inApp, email). Left out, the muted kinds are emails only, as before the ways existed. */
  mutedChannels?: unknown;
  /** The agent who changed it. */
  by: { userId: string; name: string };
  now?: Date;
}

export interface SetTicketCustomerNoticesResult {
  ticket: Ticket;
  before: CustomerNotices;
  after: CustomerNotices;
}

/**
 * An agent decides which emails the customer side of one ticket gets. It always records who did it,
 * also when everything is turned on: the ticket then keeps the agent's choice when the mailbox's
 * choice is applied to its open tickets. Only future emails change: nothing is sent again.
 */
export class SetTicketCustomerNotices {
  constructor(private readonly repository: TicketRepository) {}

  async execute(props: Props): Promise<SetTicketCustomerNoticesResult> {
    const muted = parseMutedNotices(props.muted);
    const mutedChannels = props.mutedChannels === undefined || props.mutedChannels === null ? null : parseCustomerChannels(props.mutedChannels);
    const ticket = await this.repository.findById(props.ticketId);
    if (!ticket || ticket.workspaceId !== props.workspaceId) throw new EntityNotFoundError('Ticket not found');

    const before = ticket.customerNotices;
    const after: CustomerNotices = {
      muted,
      ...(mutedChannels && { mutedChannels }),
      setBy: { by: 'agent', label: props.by.name, id: props.by.userId, at: (props.now ?? new Date()).toISOString() },
    };
    ticket.customerNotices = after;
    await this.repository.update(ticket);
    return { ticket, before, after };
  }
}
