import { CustomerNoticeChannel, CustomerNotices, cleanCustomerNotices, hasNoMutedNotices, noCustomerNoticesMuted, parseMutedNotices } from '../customer-notices';
import { TicketCustomerNotice } from '../enums/ticket-customer-notice.enum';

interface Props {
  /** The mailbox the ticket comes in through; none for the portal, the dashboard and the API. */
  mailbox?: { id: string; address: string; customerNotices: CustomerNotices } | null;
  /**
   * The email rule that held back the customer side's emails for this ticket: all of them (do not
   * email), or some kinds (the confirmation, say), which add to what the mailbox holds back.
   */
  rule?: { id: string; name: string; muted?: TicketCustomerNotice[] | 'all'; mutedChannels?: CustomerNoticeChannel[] } | null;
  /**
   * Why the email that opens the ticket was written by a machine (AutomaticEmailReason), when it
   * was: the customer side then gets nothing at all.
   */
  automaticSender?: string | null;
  /** When it is taken; now by default. */
  now?: Date;
}

/**
 * What a new ticket's customer side does not get, copied once when the ticket is created: the
 * mailbox's choice, unless a "do not email" rule or an automatic sender silences everything.
 * Changing the mailbox later never changes the tickets it already opened. Without a mailbox
 * nothing is muted.
 *
 * A rule only ever silences, so with both a rule and an automatic sender everything is muted
 * either way: the rule is named, being the team's own decision. A ticket an automatic sender
 * opened never follows its mailbox, so applying the mailbox's choice to open tickets leaves it
 * silent; only an agent can turn its emails back on.
 */
export class ResolveTicketCustomerNotices {
  execute(props: Props): CustomerNotices {
    const at = (props.now ?? new Date()).toISOString();
    const ruleMark = props.rule && { by: 'rule' as const, label: props.rule.name, id: props.rule.id, at };
    // The rule's ways come along: with them, what is muted is muted in the app too
    const ways = props.rule?.mutedChannels && { mutedChannels: [...props.rule.mutedChannels] };
    if (ruleMark && (props.rule?.muted ?? 'all') === 'all') return { muted: 'all', ...ways, setBy: ruleMark };
    if (props.automaticSender) {
      return { muted: 'all', setBy: { by: 'automatic-sender', label: props.automaticSender, at } };
    }
    const template = props.mailbox ? cleanCustomerNotices(props.mailbox.customerNotices) : noCustomerNoticesMuted();
    if (ruleMark) {
      const muted = template.muted === 'all' ? 'all' : parseMutedNotices([...template.muted, ...(props.rule?.muted as TicketCustomerNotice[])]);
      return { muted, ...ways, setBy: ruleMark };
    }
    if (!props.mailbox) return noCustomerNoticesMuted();
    if (hasNoMutedNotices(template)) return noCustomerNoticesMuted();
    return {
      muted: template.muted === 'all' ? 'all' : [...template.muted],
      setBy: { by: 'mailbox', label: props.mailbox.address, id: props.mailbox.id, at },
    };
  }
}
