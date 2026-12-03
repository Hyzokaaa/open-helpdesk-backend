import { TicketRepository } from '../repositories/ticket.repository';
import { CustomerNotices, cleanCustomerNotices, hasNoMutedNotices } from '../customer-notices';

interface Props {
  workspaceId: string;
  /** The mailbox as it is now saved: its customer notices are the ones handed to its tickets. */
  mailbox: { id: string; address: string; customerNotices: CustomerNotices };
  now?: Date;
}

/**
 * Hands a mailbox's customer notices to the tickets it opened that are still open, when the admin
 * asks for it while changing them. Only tickets that follow the mailbox change (see
 * `followsMailbox`): one a rule or an agent set keeps that choice. Closed tickets (done or
 * discarded) keep theirs too. The tickets get
 * the same value a new ticket of the mailbox would get: who set it is the mailbox, and everything
 * on carries no "set by", as on a ticket created with nothing muted. Returns how many changed.
 */
export class ApplyMailboxCustomerNoticesToOpenTickets {
  constructor(private readonly repository: TicketRepository) {}

  async execute(props: Props): Promise<number> {
    const template = cleanCustomerNotices(props.mailbox.customerNotices);
    const notices: CustomerNotices = hasNoMutedNotices(template)
      ? { muted: [] }
      : {
        muted: template.muted === 'all' ? 'all' : [...template.muted],
        setBy: { by: 'mailbox', label: props.mailbox.address, id: props.mailbox.id, at: (props.now ?? new Date()).toISOString() },
      };
    return this.repository.setCustomerNoticesOfOpenByMailbox(props.workspaceId, props.mailbox.id, notices);
  }
}
