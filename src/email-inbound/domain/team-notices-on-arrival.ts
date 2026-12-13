import { AppliedEmailRule, TeamSilence } from '../../email-rule/domain/services/email-rule-evaluate';
import { TeamNotices, joinTeamNotices, noTeamNoticesMuted } from '../../ticket/domain/team-notices';
import { TicketTeamNotice } from '../../ticket/domain/enums/ticket-team-notice.enum';

interface Props {
  /** What the rules' notifications turned off for the team. */
  silence?: TeamSilence | null;
  /**
   * A rule resolved the ticket the moment it arrived without asking to tell the team: nobody hears
   * of the new ticket, as before notifications existed.
   */
  resolvedQuietly?: AppliedEmailRule | null;
  now?: Date;
}

/** What the team does not hear of a ticket an email opens, from the rules that shaped it. */
export function teamNoticesOnArrival(props: Props): TeamNotices {
  const at = (props.now ?? new Date()).toISOString();
  const rule = props.silence ?? props.resolvedQuietly;
  if (!rule) return noTeamNoticesMuted();
  const fromRules = props.silence ? { muted: props.silence.muted, mutedChannels: props.silence.mutedChannels } : noTeamNoticesMuted();
  const quiet = props.resolvedQuietly ? { muted: [TicketTeamNotice.CREATED], mutedChannels: [] } : noTeamNoticesMuted();
  return { ...joinTeamNotices(fromRules, quiet), setBy: { by: 'rule', label: rule.name, id: rule.id, at } };
}
