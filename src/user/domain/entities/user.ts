import { TicketOpenMode } from '../../../config/domain/enums/ticket-open-mode.enum';
import { Id } from '../../../shared/domain/id';
import { UserSignupMethod } from '../enums/user-signup-method.enum';
import { UserSignupSource } from '../user-signup-source';

interface Props {
  id: string;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  isActive: boolean;
  suspendedReason?: string | null;
  activeBeforeSuspension?: boolean | null;
  isSystemAdmin: boolean;
  isEmailVerified: boolean;
  language: string;
  languageChosen?: boolean;
  theme: string;
  dateFormat?: string;
  timezone?: string;
  ticketOpenMode?: TicketOpenMode | null;
  autoCreated?: boolean;
  emailsDisabled?: boolean;
  authProvider?: string | null;
  avatarKey?: string | null;
  signupMethod?: UserSignupMethod | null;
  signupSource?: UserSignupSource | null;
  createdAt?: Date | null;
}

export class User {
  readonly id: Id;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  isActive: boolean;
  /** Why a system administrator suspended the account; set only while it is suspended (and inactive). */
  suspendedReason: string | null;
  /** Whether the account was active when it was suspended: what reactivating gives back. Null unless suspended. */
  activeBeforeSuspension: boolean | null;
  isSystemAdmin: boolean;
  isEmailVerified: boolean;
  language: string;
  /** Whether the person changed it in Preferences: a workspace's default language is not applied over it */
  languageChosen: boolean;
  theme: string;
  dateFormat: string;
  timezone: string;
  /** Where tickets open for them; null keeps their workspace's choice, or the installation's. */
  ticketOpenMode: TicketOpenMode | null;
  autoCreated: boolean;
  /**
   * No email goes to them from any workspace, except their own password resets and account
   * security; only the installation's admins set it (a workspace sets it on its member instead).
   */
  emailsDisabled: boolean;
  authProvider: string | null;
  /** Their avatar in storage, uploaded or imported from another service */
  avatarKey: string | null;
  signupMethod: UserSignupMethod | null;
  signupSource: UserSignupSource | null;
  /** Set by the database; the signup source is only accepted shortly after it */
  readonly createdAt: Date | null;

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.email = props.email;
    this.password = props.password;
    this.firstName = props.firstName;
    this.lastName = props.lastName;
    this.isActive = props.isActive;
    this.suspendedReason = props.suspendedReason ?? null;
    this.activeBeforeSuspension = props.activeBeforeSuspension ?? null;
    this.isSystemAdmin = props.isSystemAdmin;
    this.isEmailVerified = props.isEmailVerified;
    this.language = props.language;
    this.languageChosen = props.languageChosen ?? false;
    this.theme = props.theme;
    this.dateFormat = props.dateFormat ?? 'DD/MM/YYYY';
    this.timezone = props.timezone ?? 'auto';
    this.ticketOpenMode = props.ticketOpenMode ?? null;
    this.autoCreated = props.autoCreated ?? false;
    this.emailsDisabled = props.emailsDisabled ?? false;
    this.authProvider = props.authProvider ?? null;
    this.avatarKey = props.avatarKey ?? null;
    this.signupMethod = props.signupMethod ?? null;
    this.signupSource = props.signupSource ?? null;
    this.createdAt = props.createdAt ?? null;
  }

  getId(): string {
    return this.id.get();
  }
}
