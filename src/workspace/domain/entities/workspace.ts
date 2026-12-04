import { AvatarStyle } from '../../../config/domain/enums/avatar-style.enum';
import { TicketOpenMode } from '../../../config/domain/enums/ticket-open-mode.enum';
import { DEFAULT_REOPEN_WINDOW_DAYS } from '../../../ticket/domain/ticket-reopen-window';
import { Id } from '../../../shared/domain/id';

export interface SlaPriorityTargets {
  critical: number | null;
  high: number | null;
  medium: number | null;
  low: number | null;
}

export interface SlaPolicy {
  firstResponse: SlaPriorityTargets;
  resolution: SlaPriorityTargets;
}

interface Props {
  id: string;
  name: string;
  slug: string;
  description: string;
  accountId?: string | null;
  palette?: string | null;
  /** Language of emails to people without an account yet, such as a new invitee; null falls back to the inviter's */
  defaultLanguage?: string | null;
  /**
   * Whether an admin picked defaultLanguage (when creating the workspace or in its settings). Only
   * then does it also lead the portal, the sign-in page on its domain and new users; set by itself
   * from the creator's language, it only reaches invitations and Matrix rooms.
   */
  defaultLanguageChosen?: boolean;
  slaPolicy?: SlaPolicy | null;
  portalEnabled?: boolean;
  publicKbEnabled?: boolean;
  customDomain?: string | null;
  customDomainVerified?: boolean;
  domainVerificationToken?: string | null;
  customDomainCheckFailures?: number;
  customDomainFailingSince?: Date | null;
  appName?: string | null;
  appSubtitle?: string | null;
  logo?: string | null;
  icon?: string | null;
  avatarStyle?: AvatarStyle | null;
  ticketOpenMode?: TicketOpenMode | null;
  reopenWindowDays?: number;
  deletedAt?: Date | null;
  deletedById?: string | null;
  purgeAt?: Date | null;
  purgeReminderSentAt?: Date | null;
  suspendedAt?: Date | null;
  suspendedById?: string | null;
  suspendedReason?: string | null;
  suspendedWithOwner?: boolean;
  lastSuspensionStartedAt?: Date | null;
  lastSuspensionEndedAt?: Date | null;
}

export class Workspace {
  readonly id: Id;
  name: string;
  slug: string;
  description: string;
  accountId: string | null;
  palette: string | null;
  defaultLanguage: string | null;
  defaultLanguageChosen: boolean;
  slaPolicy: SlaPolicy | null;
  /** Anyone can open tickets and follow them through their email link without signing in. */
  portalEnabled: boolean;
  /** Published knowledge base articles can be read without signing in. */
  publicKbEnabled: boolean;
  customDomain: string | null;
  customDomainVerified: boolean;
  domainVerificationToken: string | null;
  /** Daily checks in a row that found the verified domain no longer pointing to the installation. */
  customDomainCheckFailures: number;
  customDomainFailingSince: Date | null;
  appName: string | null;
  appSubtitle: string | null;
  logo: string | null;
  icon: string | null;
  /** How people without a photo are drawn here; null keeps the installation's choice. */
  avatarStyle: AvatarStyle | null;
  /** Where its tickets open; null keeps the installation's choice. A person's own choice wins over it. */
  ticketOpenMode: TicketOpenMode | null;
  /** Days after it is resolved that the customer writing reopens a ticket; after that it opens a follow-up. 0: never. */
  reopenWindowDays: number;
  /** Deleted and waiting to be purged; null while the workspace is live. */
  deletedAt: Date | null;
  deletedById: string | null;
  purgeAt: Date | null;
  purgeReminderSentAt: Date | null;
  /**
   * Suspended by a system administrator (abuse, non-payment, a pause): off for everyone and
   * everything, with no purge date, until it is reactivated. Null while it is live.
   */
  suspendedAt: Date | null;
  suspendedById: string | null;
  suspendedReason: string | null;
  /** Suspended because its owner was: it comes back when the owner does. */
  suspendedWithOwner: boolean;
  /** The last suspension that ended, so email that arrived meanwhile can be told apart. */
  lastSuspensionStartedAt: Date | null;
  lastSuspensionEndedAt: Date | null;

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.name = props.name;
    this.slug = props.slug;
    this.description = props.description;
    this.accountId = props.accountId ?? null;
    this.palette = props.palette ?? null;
    this.defaultLanguage = props.defaultLanguage ?? null;
    this.defaultLanguageChosen = props.defaultLanguageChosen ?? false;
    this.slaPolicy = props.slaPolicy ?? null;
    this.portalEnabled = props.portalEnabled ?? true;
    this.publicKbEnabled = props.publicKbEnabled ?? true;
    this.customDomain = props.customDomain ?? null;
    this.customDomainVerified = props.customDomainVerified ?? false;
    this.domainVerificationToken = props.domainVerificationToken ?? null;
    this.customDomainCheckFailures = props.customDomainCheckFailures ?? 0;
    this.customDomainFailingSince = props.customDomainFailingSince ?? null;
    this.appName = props.appName ?? null;
    this.appSubtitle = props.appSubtitle ?? null;
    this.logo = props.logo ?? null;
    this.icon = props.icon ?? null;
    this.avatarStyle = props.avatarStyle ?? null;
    this.ticketOpenMode = props.ticketOpenMode ?? null;
    this.reopenWindowDays = props.reopenWindowDays ?? DEFAULT_REOPEN_WINDOW_DAYS;
    this.deletedAt = props.deletedAt ?? null;
    this.deletedById = props.deletedById ?? null;
    this.purgeAt = props.purgeAt ?? null;
    this.purgeReminderSentAt = props.purgeReminderSentAt ?? null;
    this.suspendedAt = props.suspendedAt ?? null;
    this.suspendedById = props.suspendedById ?? null;
    this.suspendedReason = props.suspendedReason ?? null;
    this.suspendedWithOwner = props.suspendedWithOwner ?? false;
    this.lastSuspensionStartedAt = props.lastSuspensionStartedAt ?? null;
    this.lastSuspensionEndedAt = props.lastSuspensionEndedAt ?? null;
  }

  isSuspended(): boolean {
    return this.suspendedAt !== null;
  }

  /** Whether something received at that moment arrived while the workspace was suspended (the last time). */
  arrivedWhileSuspended(at: Date): boolean {
    if (this.suspendedAt) return at >= this.suspendedAt;
    if (!this.lastSuspensionStartedAt || !this.lastSuspensionEndedAt) return false;
    return at >= this.lastSuspensionStartedAt && at <= this.lastSuspensionEndedAt;
  }

  getId(): string {
    return this.id.get();
  }
}
