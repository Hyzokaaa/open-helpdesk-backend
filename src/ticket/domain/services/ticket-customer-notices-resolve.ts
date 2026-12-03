import { CustomerNotices, cleanCustomerNotices, hasNoMutedNotices, noCustomerNoticesMuted } from '../customer-notices';

interface Props {
  /** The mailbox the ticket comes in through; none for the portal, the dashboard and the API. */
  mailbox?: { id: string; address: string; customerNotices: CustomerNotices } | null;
  /** The email rule that said "do not email" for this ticket. */
  rule?: { id: string; name: string } | null;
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
    if (props.rule) {
      return { muted: 'all', setBy: { by: 'rule', label: props.rule.name, id: props.rule.id, at } };
    }
    if (props.automaticSender) {
      return { muted: 'all', setBy: { by: 'automatic-sender', label: props.automaticSender, at } };
    }
    if (!props.mailbox) return noCustomerNoticesMuted();
    const template = cleanCustomerNotices(props.mailbox.customerNotices);
    if (hasNoMutedNotices(template)) return noCustomerNoticesMuted();
    return {
      muted: template.muted === 'all' ? 'all' : [...template.muted],
      setBy: { by: 'mailbox', label: props.mailbox.address, id: props.mailbox.id, at },
    };
  }
}
