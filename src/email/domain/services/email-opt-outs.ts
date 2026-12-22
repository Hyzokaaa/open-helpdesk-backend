import { User } from '../../../user/domain/entities/user';
import { UserRepository } from '../../../user/domain/repositories/user.repository';
import { WorkspaceMemberRepository } from '../../../workspace/domain/repositories/workspace-member.repository';
import { WorkspaceMember } from '../../../workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../workspace/domain/enums/workspace-role.enum';
import { TicketRepository } from '../../../ticket/domain/repositories/ticket.repository';
import { TicketCustomerNotice } from '../../../ticket/domain/enums/ticket-customer-notice.enum';
import { CustomerNotices, CustomerNoticesSetBy, isCustomerNoticeMuted } from '../../../ticket/domain/customer-notices';
import { Ticket } from '../../../ticket/domain/entities/ticket';
import { isRequesterOnly } from '../../../ticket/domain/ticket-requester-side';

/**
 * The customer side of a ticket: a contact of the workspace, or someone with no membership. The
 * team (admins, supervisors, agents) is never on it, and neither is an installation admin, also
 * one who is a contact of the workspace (as before customer emails were per kind).
 */
export function isCustomerSide(member: Pick<WorkspaceMember, 'role'> | null | undefined, user: Pick<User, 'isSystemAdmin'>): boolean {
  if (user.isSystemAdmin) return false;
  return !member || member.role === WorkspaceRole.USER;
}

/**
 * The customer side of this ticket: its requester when not also its assignee, whatever their role
 * (an agent who asked for something hears of it as anyone who asks), and otherwise as `isCustomerSide`.
 */
export function isCustomerSideOf(
  ticket: Pick<Ticket, 'reporterId' | 'assignees' | 'source'> | null | undefined,
  member: Pick<WorkspaceMember, 'role'> | null | undefined,
  user: Pick<User, 'isSystemAdmin' | 'getId'>,
): boolean {
  return isRequesterOnly(ticket, user.getId()) || isCustomerSide(member, user);
}

/** Why an email to someone is left out: the person must not be emailed, or the ticket mutes that kind. */
export type EmailBlockReason = 'opted-out' | 'customer-notice-muted';

export interface EmailBlocks {
  /** By user id, the people left out and why; the first rule that applies wins. */
  reasons: Map<string, EmailBlockReason>;
  /** The ticket's choice when one was asked about, for the record of what was muted. */
  customerNotices: CustomerNotices | null;
}

/**
 * The one place that decides whether an email may go out, most restrictive first: a person the
 * installation's admins stopped (from any workspace), a member a workspace stopped (a rule or an
 * admin, for a contact that must not be written to) or the kind of email stopped for that contact, then, for the customer side of a ticket only,
 * what the ticket mutes (`'all'`, or the kind of email asked about). The person's own notification
 * preferences come after, where the caller looks at them.
 * Their tickets, comments and notices in the app go on as always; only the email is left out.
 * Password resets and account security never ask here.
 */
export class EmailOptOuts {
  constructor(
    private readonly memberRepository: WorkspaceMemberRepository,
    /** Only to look people up by address; without it addresses of unknown people always pass. */
    private readonly userRepository: UserRepository | null = null,
    /** Only for what a ticket mutes; without it a ticket's own choice is not looked at. */
    private readonly ticketRepository: TicketRepository | null = null,
  ) {}

  /** Who of these users gets no email of this kind about the ticket, and why. */
  async check(workspaceId: string | null, users: User[], ticketId?: string | null, notice?: TicketCustomerNotice | null): Promise<EmailBlocks> {
    const reasons = new Map<string, EmailBlockReason>();
    for (const u of users) if (u.emailsDisabled) reasons.set(u.getId(), 'opted-out');
    if (!workspaceId || users.length === 0) return { reasons, customerNotices: null };
    const members = new Map((await this.memberRepository.findByWorkspaceId(workspaceId)).map((m) => [m.userId, m]));
    const ticket = await this.ticketOf(workspaceId, ticketId);
    const customerNotices = ticket?.customerNotices ?? null;
    const muted = isCustomerNoticeMuted(customerNotices, notice);
    for (const user of users) {
      if (reasons.has(user.getId())) continue;
      const member = members.get(user.getId());
      // Stopped by hand or by a rule, or suspended: this workspace writes them nothing
      if (member?.emailsDisabled || member?.suspended) reasons.set(user.getId(), 'opted-out');
      // The workspace stopped this kind for the contact
      else if (notice && member && isCustomerSideOf(ticket, member, user) && member.mutedCustomerNotices.includes(notice)) reasons.set(user.getId(), 'opted-out');
      else if (muted && isCustomerSideOf(ticket, member, user)) reasons.set(user.getId(), 'customer-notice-muted');
    }
    return { reasons, customerNotices };
  }

  /** The ids of these users that get no email (of this kind, about this ticket) from the workspace. */
  async blockedUserIds(workspaceId: string | null, users: User[], ticketId?: string | null, notice?: TicketCustomerNotice | null): Promise<Set<string>> {
    return new Set((await this.check(workspaceId, users, ticketId, notice)).reasons.keys());
  }

  private async ticketOf(workspaceId: string, ticketId: string | null | undefined): Promise<Ticket | null> {
    if (!ticketId || !this.ticketRepository) return null;
    const ticket = await this.ticketRepository.findById(ticketId);
    return ticket && ticket.workspaceId === workspaceId ? ticket : null;
  }

  /** Whether this one user can be emailed from the workspace (this kind of email, about this ticket). */
  async allows(workspaceId: string | null, user: User, ticketId?: string | null, notice?: TicketCustomerNotice | null): Promise<boolean> {
    return !(await this.blockedUserIds(workspaceId, [user], ticketId, notice)).has(user.getId());
  }

  /** Whether the person with this id can be emailed from the workspace (unknown ids can). */
  async allowsUserId(workspaceId: string | null, userId: string, ticketId?: string | null, notice?: TicketCustomerNotice | null): Promise<boolean> {
    const user = this.userRepository ? await this.userRepository.findById(userId) : null;
    return user ? this.allows(workspaceId, user, ticketId, notice) : true;
  }

  /** Whether an address can be emailed from the workspace: someone not (yet) a user always can. */
  async allowsAddress(workspaceId: string | null, email: string): Promise<boolean> {
    const user = this.userRepository ? await this.userRepository.findByEmail(email) : null;
    return user ? this.allows(workspaceId, user) : true;
  }
}

/** What a ticket muted, as recorded on an email left out because of it. */
export interface MutedNotice {
  notice: TicketCustomerNotice | null;
  setBy: CustomerNoticesSetBy | null;
}

/** The outcome recorded for an email left out on purpose: shown as "not sent" with its reason. */
export const OPTED_OUT_RESULT = { success: false, optedOut: true } as const;

type LeftOutResult = { success: false; optedOut: true; muted?: MutedNotice };

interface LeftOutRecorder {
  execute(props: { result: LeftOutResult; type: string; to: string[]; subject: string; workspaceId: string; ticketId: string; ticketName: string }): Promise<void>;
}

/**
 * Records, for each person left out, that the email about the ticket was not sent and why. With
 * `muted`, the reason is the ticket's customer emails setting (`customer-notice-muted`), not the person.
 */
export async function recordOptedOut(
  recorder: LeftOutRecorder,
  users: User[],
  about: { type: string; workspaceId: string; ticketId: string; ticketName: string; muted?: MutedNotice },
): Promise<void> {
  const result: LeftOutResult = about.muted ? { ...OPTED_OUT_RESULT, muted: about.muted } : OPTED_OUT_RESULT;
  for (const user of users) {
    await recorder.execute({ result, type: about.type, to: [user.email], subject: about.ticketName, workspaceId: about.workspaceId, ticketId: about.ticketId, ticketName: about.ticketName });
  }
}

/** The record of a muted email: which kind, and who muted it on the ticket. */
export function mutedNoticeOf(notices: CustomerNotices | null, notice: TicketCustomerNotice | null | undefined): MutedNotice {
  return { notice: notice ?? null, setBy: notices?.setBy ?? null };
}
