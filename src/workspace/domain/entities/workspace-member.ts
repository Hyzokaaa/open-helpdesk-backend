import { Id } from '../../../shared/domain/id';
import { WorkspaceRole } from '../enums/workspace-role.enum';
import { TicketCustomerNotice } from '../../../ticket/domain/enums/ticket-customer-notice.enum';

/** Who stopped the emails to a member: a rule, or an admin by hand. */
export type EmailsDisabledReason =
  | { by: 'rule'; ruleId: string; ruleName: string }
  | { by: 'admin'; userId: string; userName: string };

interface Props {
  id: string;
  workspaceId: string;
  userId: string;
  role: WorkspaceRole;
  organizationId?: string | null;
  emailsDisabled?: boolean;
  emailsDisabledReason?: EmailsDisabledReason | null;
  suspended?: boolean;
  mutedCustomerNotices?: TicketCustomerNotice[];
  notes?: string | null;
  joinedAt?: Date | null;
  workspaceSuspended?: boolean;
}

export class WorkspaceMember {
  readonly id: Id;
  workspaceId: string;
  userId: string;
  role: WorkspaceRole;
  organizationId: string | null;
  /** No email goes to them from this workspace: a contact that must not be written to (noreply@, a request). */
  emailsDisabled: boolean;
  emailsDisabledReason: EmailsDisabledReason | null;
  /**
   * Suspended by the workspace's admin: kept with its role, organization and tickets, but it
   * cannot open the workspace and gets none of its emails until it is let back in.
   */
  suspended: boolean;
  /**
   * The kinds of customer email this workspace does not send them (a contact), on top of what a
   * mailbox or a ticket mutes. All of them at once is emailsDisabled.
   */
  mutedCustomerNotices: TicketCustomerNotice[];
  /** What the team keeps about them, for the team only. */
  notes: string | null;
  /** When they joined, shown on their page; null for members not yet stored. */
  readonly joinedAt: Date | null;
  /**
   * The workspace itself is suspended by the installation's administrators, as read with the
   * membership: EnsureWorkspacePermission turns its members away (never stored on the member).
   */
  readonly workspaceSuspended: boolean;

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.workspaceId = props.workspaceId;
    this.userId = props.userId;
    this.role = props.role;
    this.organizationId = props.organizationId ?? null;
    this.emailsDisabled = props.emailsDisabled ?? false;
    this.emailsDisabledReason = this.emailsDisabled ? (props.emailsDisabledReason ?? null) : null;
    this.suspended = props.suspended ?? false;
    this.mutedCustomerNotices = props.mutedCustomerNotices ?? [];
    this.notes = props.notes ?? null;
    this.joinedAt = props.joinedAt ?? null;
    this.workspaceSuspended = props.workspaceSuspended ?? false;
  }

  getId(): string {
    return this.id.get();
  }
}
