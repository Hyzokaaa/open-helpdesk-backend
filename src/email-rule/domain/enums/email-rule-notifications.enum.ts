import { TicketCustomerNotice } from '../../../ticket/domain/enums/ticket-customer-notice.enum';
import { TeamNoticeChannel, TicketTeamNotice } from '../../../ticket/domain/enums/ticket-team-notice.enum';
import { CustomerNoticeChannel } from '../../../ticket/domain/customer-notices';

/**
 * The four choices of a notifications action as 1.44's first version stored them in its value.
 * Rules saved that way are read as the matching NotificationSettings: nothing is migrated.
 */
export enum EmailRuleNotifications {
  EVERYONE = 'everyone',
  /** The team is told; the customer side gets no email about this ticket. */
  TEAM_ONLY = 'team-only',
  /** The customer side gets its emails; the team gets no "new ticket" notice. */
  CUSTOMER_ONLY = 'customer-only',
  NONE = 'none',
}

/**
 * What a notifications action turns off, for the customer side and for the team: the events
 * (`'all'` is nobody told of anything) and the ways, which count for every event.
 */
export interface NotificationSettings {
  customerMuted: TicketCustomerNotice[] | 'all';
  customerChannels: CustomerNoticeChannel[];
  teamMuted: TicketTeamNotice[] | 'all';
  teamChannels: TeamNoticeChannel[];
}

const NO_EMAILS = { customerMuted: [], customerChannels: [CustomerNoticeChannel.EMAIL] };
const NO_NEW_TICKET = { teamMuted: [TicketTeamNotice.CREATED], teamChannels: [] };

/**
 * Each of the old values, as the settings that do exactly what it did: leaving the customer side
 * out stopped its emails (never what it sees in the app), and leaving the team out held back only
 * the "new ticket" notice.
 */
export const LEGACY_NOTIFICATIONS: Record<EmailRuleNotifications, NotificationSettings> = {
  [EmailRuleNotifications.EVERYONE]: { customerMuted: [], customerChannels: [], teamMuted: [], teamChannels: [] },
  [EmailRuleNotifications.TEAM_ONLY]: { ...NO_EMAILS, teamMuted: [], teamChannels: [] },
  [EmailRuleNotifications.CUSTOMER_ONLY]: { customerMuted: [], customerChannels: [], ...NO_NEW_TICKET },
  [EmailRuleNotifications.NONE]: { ...NO_EMAILS, ...NO_NEW_TICKET },
};
