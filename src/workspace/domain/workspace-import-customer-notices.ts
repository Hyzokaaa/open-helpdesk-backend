import { CustomerNotices, cleanCustomerNotices, hasNoMutedNotices } from '../../ticket/domain/customer-notices';
import { TicketCustomerNotice } from '../../ticket/domain/enums/ticket-customer-notice.enum';
import { TeamNotices, cleanTeamNotices, noTeamNoticesMuted } from '../../ticket/domain/team-notices';

/**
 * A mailbox's customer emails as an export file has them: `customerNotices` since 1.41, else the
 * older `autoReply` (false meant no confirmation), the same mapping as the migration that removed it.
 */
export function importedMailboxNotices(m: { customerNotices?: unknown; autoReply?: boolean }): CustomerNotices {
  if (m.customerNotices != null) return { muted: cleanCustomerNotices(m.customerNotices).muted };
  return m.autoReply === false ? { muted: [TicketCustomerNotice.RECEIVED] } : { muted: [] };
}

/**
 * A ticket's customer emails as an export file has them. Who set them keeps its kind, name and
 * time, never its id (a mailbox, rule or user of the source). A file without the field mutes
 * nothing, unless it says a rule stopped every email (`emailsDisabled`, as the migration reads it).
 */
export function importedTicketNotices(t: { customerNotices?: unknown; emailsDisabled?: boolean }, now: Date = new Date()): CustomerNotices {
  if (t.customerNotices != null) {
    const notices = cleanCustomerNotices(t.customerNotices);
    const kept = notices.setBy && { by: notices.setBy.by, ...(notices.setBy.label && { label: notices.setBy.label }), at: notices.setBy.at };
    if (hasNoMutedNotices(notices)) {
      // Everything on still keeps who chose it, unless it was the mailbox: an agent's choice is not overridden later
      return kept && kept.by !== 'mailbox' ? { muted: [], setBy: kept } : { muted: [] };
    }
    return { muted: notices.muted, ...(notices.mutedChannels && { mutedChannels: notices.mutedChannels }), setBy: kept || { by: 'import' as const, at: now.toISOString() } };
  }
  if (t.emailsDisabled === true) return { muted: 'all', setBy: { by: 'rule', at: now.toISOString() } };
  return { muted: [] };
}

/**
 * What the team does not hear of a ticket, as an export file has it (since 1.44). Who set it keeps
 * their kind, name and time, never their id (a rule or user of the source). A file without the
 * field turns nothing off.
 */
export function importedTeamNotices(t: { teamNotices?: unknown }): TeamNotices {
  if (t.teamNotices == null) return noTeamNoticesMuted();
  const { muted, mutedChannels, setBy } = cleanTeamNotices(t.teamNotices);
  return { muted, mutedChannels, ...(setBy && { setBy: { by: setBy.by, ...(setBy.label && { label: setBy.label }), at: setBy.at } }) };
}
