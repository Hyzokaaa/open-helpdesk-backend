import { IdGenerator } from '../../../shared/domain/id-generator';
import { EventPublisher } from '../../../shared/domain/event-publisher';
import { User } from '../../../user/domain/entities/user';
import { Notification } from '../entities/notification';
import { NotificationPreference } from '../entities/notification-preference';
import { NotificationRepository } from '../repositories/notification.repository';
import { NotificationPreferenceRepository } from '../repositories/notification-preference.repository';
import { MATRIX_PERSONAL_NOTICE_EVENT, MatrixPersonalNotice, MatrixPersonalNoticeEvent } from '../matrix-personal-notice';
import { EmailOptOuts, MutedNotice, mutedNoticeOf } from '../../../email/domain/services/email-opt-outs';
import { TicketCustomerNotice } from '../../../ticket/domain/enums/ticket-customer-notice.enum';
import { TicketTeamNotice } from '../../../ticket/domain/enums/ticket-team-notice.enum';
import { SilencedOn, TicketNoticeSilence } from './notification-ticket-silence';

interface DispatchProps {
  users: User[];
  type: string;
  /** The same for everyone, or worded for each user (in their language). */
  title: string | ((user: User) => string);
  ticketId: string | null;
  workspaceSlug: string;
  inAppPrefKey: keyof NotificationPreference;
  /** Omit for in-app-only notifications. */
  emailPrefKey?: keyof NotificationPreference;
  /** False to only work out the email recipients, without notifying in the app. */
  inApp?: boolean;
  /** Also on Matrix, to whoever asks for it there; needs the event publisher. */
  matrix?: { prefKey: keyof NotificationPreference; notice: MatrixPersonalNotice };
  /** Users already told on a channel by another notice of the same occurrence: never twice there. */
  skip?: NotifiedChannels;
  /**
   * The workspace it happens in: its notifications are found by it (a custom domain shows only its
   * own), and its contacts that must not be emailed are left out of the email.
   */
  workspaceId: string;
  /** What this email is for the customer side of the ticket, so the ticket's customer emails setting applies. */
  customerNotice?: TicketCustomerNotice;
  /** What this notice is for the team, so the ticket's team notices apply (what an email rule or an agent turned off); without it, they never do. */
  teamNotice?: TicketTeamNotice;
  /**
   * Who did it, when they are among the users: on each channel they are told only while their
   * "my own actions" switch for it is on. The caller leaves the actor out when they are a customer.
   * Two when somebody opened it for somebody else.
   */
  actorId?: string | readonly string[];
}

/** The user IDs told on each channel. */
export interface NotifiedChannels {
  inApp: Set<string>;
  email: Set<string>;
  matrix: Set<string>;
}

export interface DispatchResult {
  emailRecipients: Map<string, string[]>;
  notified: NotifiedChannels;
  /** Who would have had the email but must not be emailed: the caller records it as not sent. */
  optedOut: User[];
  /** Who would have had it but the ticket mutes it for its customer side, and what was muted: recorded apart. */
  muted: User[];
  mutedNotice: MutedNotice | null;
}

export class DispatchNotifications {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly notificationRepository: NotificationRepository,
    private readonly preferenceRepository: NotificationPreferenceRepository,
    /** Where the Matrix notices go (the Matrix module listens); without it there are none. */
    private readonly events: EventPublisher | null = null,
    /** Who must not be emailed in the workspace; without it, only people stopped installation-wide are left out. */
    private readonly optOuts: EmailOptOuts | null = null,
    /** What a ticket keeps from its team and its customer side; without it, nothing is. */
    private readonly ticketSilence: TicketNoticeSilence | null = null,
  ) {}

  async execute(props: DispatchProps): Promise<DispatchResult> {
    const notified: NotifiedChannels = { inApp: new Set(), email: new Set(), matrix: new Set() };
    if (props.users.length === 0) return { emailRecipients: new Map(), notified, optedOut: [], muted: [], mutedNotice: null };

    const userIds = props.users.map((u) => u.getId());
    const prefs = await this.preferenceRepository.findByUserIds(userIds);
    const silenced: SilencedOn | null = this.ticketSilence
      ? await this.ticketSilence.execute({ workspaceId: props.workspaceId, ticketId: props.ticketId, users: props.users, teamNotice: props.teamNotice, customerNotice: props.customerNotice })
      : null;
    const skipped = (channel: keyof NotifiedChannels, user: User) =>
      !!props.skip?.[channel].has(user.getId())
      || !ownActionAllowed(props.actorId, channel, user.getId(), prefs)
      || !!silenced?.(channel, user.getId());

    // In-app notifications
    for (const user of props.inApp === false ? [] : props.users) {
      if (skipped('inApp', user)) continue;
      if (this.shouldNotifyInApp(prefs.get(user.getId()), props.inAppPrefKey)) {
        notified.inApp.add(user.getId());
        await this.notificationRepository.create(
          new Notification({
            id: this.idGenerator.create(),
            userId: user.getId(),
            type: props.type,
            title: typeof props.title === 'string' ? props.title : props.title(user),
            ticketId: props.ticketId,
            workspaceSlug: props.workspaceSlug,
            workspaceId: props.workspaceId,
            isRead: false,
          }),
        );
      }
    }

    for (const userId of this.notifyOnMatrix(props, prefs, silenced)) notified.matrix.add(userId);

    // Group email recipients by language
    const emailRecipients = new Map<string, string[]>();
    const emailPrefKey = props.emailPrefKey;
    if (!emailPrefKey) return { emailRecipients, notified, optedOut: [], muted: [], mutedNotice: null };
    // Never counted as told by email when they were not, so another notice does not skip them either
    const blocks = this.optOuts
      ? await this.optOuts.check(props.workspaceId ?? null, props.users, props.ticketId, props.customerNotice)
      : { reasons: new Map(props.users.filter((u) => u.emailsDisabled).map((u) => [u.getId(), 'opted-out' as const])), customerNotices: null };
    const left: User[] = [];
    const muted: User[] = [];
    for (const user of props.users) {
      if (skipped('email', user)) continue;
      const reason = blocks.reasons.get(user.getId());
      if (reason) {
        // Recorded only when the person's own preferences would have let it through
        if (this.shouldNotifyEmail(prefs.get(user.getId()), emailPrefKey)) (reason === 'customer-notice-muted' ? muted : left).push(user);
        continue;
      }
      if (this.shouldNotifyEmail(prefs.get(user.getId()), emailPrefKey)) {
        notified.email.add(user.getId());
        const lang = user.language || 'en';
        if (!emailRecipients.has(lang)) emailRecipients.set(lang, []);
        emailRecipients.get(lang)!.push(user.email);
      }
    }

    return { emailRecipients, notified, optedOut: left, muted, mutedNotice: muted.length > 0 ? mutedNoticeOf(blocks.customerNotices, props.customerNotice) : null };
  }

  /** Off unless the user turned Matrix on: it needs a verified Matrix account first. Returns whom it asked for. */
  private notifyOnMatrix(props: DispatchProps, prefs: Map<string, NotificationPreference>, silenced: SilencedOn | null): string[] {
    if (!props.matrix || !this.events || !props.ticketId) return [];
    const key = props.matrix.prefKey;
    const userIds = props.users
      .filter((user) => {
        if (props.skip?.matrix.has(user.getId())) return false;
        if (silenced?.('matrix', user.getId())) return false;
        if (!ownActionAllowed(props.actorId, 'matrix', user.getId(), prefs)) return false;
        const pref = prefs.get(user.getId());
        return !!pref && pref.matrixEnabled && pref[key] === true;
      })
      .map((user) => user.getId());
    if (userIds.length === 0) return [];
    const event: MatrixPersonalNoticeEvent = { ...props.matrix.notice, userIds: [...new Set(userIds)], ticketId: props.ticketId, workspaceSlug: props.workspaceSlug };
    this.events.emit(MATRIX_PERSONAL_NOTICE_EVENT, event);
    return event.userIds;
  }

  private shouldNotifyInApp(
    pref: NotificationPreference | undefined,
    key: keyof NotificationPreference,
  ): boolean {
    if (!pref) return true;
    return pref.inAppEnabled && pref[key] === true;
  }

  private shouldNotifyEmail(
    pref: NotificationPreference | undefined,
    key: keyof NotificationPreference,
  ): boolean {
    if (!pref) return true;
    return pref.emailEnabled && pref[key] === true;
  }
}

const OWN_ACTION_KEYS: Record<keyof NotifiedChannels, 'inAppOwnActions' | 'emailOwnActions' | 'matrixOwnActions'> = {
  inApp: 'inAppOwnActions',
  email: 'emailOwnActions',
  matrix: 'matrixOwnActions',
};

/** Anyone else always passes; the actor only while their switch for the channel is on (on until they turn it off). */
function ownActionAllowed(actorId: string | readonly string[] | undefined, channel: keyof NotifiedChannels, userId: string, prefs: Map<string, NotificationPreference>): boolean {
  if (!actorId || !(typeof actorId === 'string' ? actorId === userId : actorId.includes(userId))) return true;
  return prefs.get(userId)?.[OWN_ACTION_KEYS[channel]] !== false;
}
