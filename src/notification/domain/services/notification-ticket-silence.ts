import { User } from '../../../user/domain/entities/user';
import { TicketRepository } from '../../../ticket/domain/repositories/ticket.repository';
import { WorkspaceMemberRepository } from '../../../workspace/domain/repositories/workspace-member.repository';
import { TeamNoticeChannel, TicketTeamNotice } from '../../../ticket/domain/enums/ticket-team-notice.enum';
import { TicketCustomerNotice } from '../../../ticket/domain/enums/ticket-customer-notice.enum';
import { isTeamNoticeMuted, mutesSomething } from '../../../ticket/domain/team-notices';
import { CustomerNoticeChannel, isCustomerNoticeMuted } from '../../../ticket/domain/customer-notices';
import { isCustomerSideOf } from '../../../email/domain/services/email-opt-outs';

/** A person's own ways of being told. */
export type PersonalChannel = 'inApp' | 'email' | 'matrix';

/** Whether a user is left out on a way. */
export type SilencedOn = (channel: PersonalChannel, userId: string) => boolean;

interface Props {
  workspaceId: string;
  ticketId: string | null;
  users: User[];
  /** What the notice is for the team; without it the ticket's team notices do not apply (a rule's "notify", which always goes out). */
  teamNotice?: TicketTeamNotice;
  /** What the notice is for the customer side; without it only everything off, or the way off, counts. */
  customerNotice?: TicketCustomerNotice;
}

const TEAM_CHANNELS: Record<PersonalChannel, TeamNoticeChannel> = { inApp: TeamNoticeChannel.IN_APP, email: TeamNoticeChannel.EMAIL, matrix: TeamNoticeChannel.CHAT };

/**
 * Who a ticket keeps a notice from, on each way: its team by the ticket's team notices, its
 * customer side by its customer notices in the app, their personal chat included (their emails are left out with the people who
 * must not be emailed, where it is recorded). Null when the ticket turns nothing off for these
 * users, so the caller looks no further.
 */
export class TicketNoticeSilence {
  constructor(
    private readonly ticketRepository: TicketRepository,
    private readonly memberRepository: WorkspaceMemberRepository,
  ) {}

  async execute(props: Props): Promise<SilencedOn | null> {
    if (!props.ticketId || props.users.length === 0) return null;
    const ticket = await this.ticketRepository.findById(props.ticketId);
    if (!ticket || ticket.workspaceId !== props.workspaceId) return null;
    const teamOff = !!props.teamNotice && mutesSomething(ticket.teamNotices);
    const customerOff = isCustomerNoticeMuted(ticket.customerNotices, props.customerNotice, CustomerNoticeChannel.IN_APP);
    if (!teamOff && !customerOff) return null;

    const members = new Map((await this.memberRepository.findByWorkspaceId(props.workspaceId)).map((m) => [m.userId, m]));
    const customers = new Set(props.users.filter((u) => isCustomerSideOf(ticket, members.get(u.getId()), u)).map((u) => u.getId()));
    return (channel, userId) => {
      // The customer side has no way of its own for chats: a personal chat goes with its notices in the app
      if (customers.has(userId)) return customerOff && (channel === 'inApp' || channel === 'matrix');
      return teamOff && isTeamNoticeMuted(ticket.teamNotices, TEAM_CHANNELS[channel], props.teamNotice!);
    };
  }
}
