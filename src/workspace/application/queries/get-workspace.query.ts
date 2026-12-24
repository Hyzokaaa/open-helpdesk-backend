import { WorkspaceEmailSenderRepository } from '../../domain/repositories/workspace-email-sender.repository';
import { EntityNotFoundError } from '../../../shared/domain/errors';
import { isCustomDomainTrusted } from '../../domain/services/workspace-custom-domain-trust';
import { Query } from '../../../shared/domain/query';
import { WorkspaceFeature } from '../../domain/workspace-features';
import { CustomDomainStates } from '../../domain/services/workspace-custom-domain-state';
import { WorkspaceRepository } from '../../domain/repositories/workspace.repository';
import { MailboxRepository } from '../../../mailbox/domain/repositories/mailbox.repository';
import { EnsureWorkspacePermission } from '../../domain/services/workspace-ensure-permission';
import { AccountRepository } from '../../../account/domain/repositories/account.repository';
import { WorkspaceTicketReferenceRepository } from '../../domain/repositories/workspace-ticket-reference.repository';
import { WorkspaceMemberRepository } from '../../domain/repositories/workspace-member.repository';
import { WorkspaceMemberCounts } from '../../domain/workspace-people';
import { hasPermission, PERMISSIONS } from '../../domain/permissions';

/** Which features the workspace has, and what its domain does without that one. */
export interface WorkspaceFeatureFacts extends CustomDomainStates {
  unavailable(workspaceId: string): Promise<WorkspaceFeature[]>;
}

interface Props {
  slug: string;
  userId: string;
  isSystemAdmin: boolean;
}

export interface WorkspaceResponse {
  id: string;
  name: string;
  slug: string;
  description: string;
  /** Suspended by the installation's administrators, who alone open it then, and why */
  suspended: boolean;
  suspendedReason: string | null;
  /** The colours it is shown in; null for the default ones. */
  palette: string | null;
  /** The colours it has saved, also while it is not shown in them. */
  savedPalette: string | null;
  /** The features this workspace does not have (WorkspaceFeature); none in an installation that limits nothing. */
  unavailableFeatures: string[];
  defaultLanguage: string | null;
  /** Whether an admin picked defaultLanguage, so that it also leads the portal and new users */
  defaultLanguageChosen: boolean;
  supportEmail: string | null;
  portalEnabled: boolean;
  publicKbEnabled: boolean;
  customDomain: string | null;
  customDomainVerified: boolean;
  domainVerificationToken: string | null;
  /** Since when the daily check finds the domain not pointing here (ISO), null while it passes. */
  customDomainFailingSince: string | null;
  /** Its domain only leads to the installation's address, until then (ISO); null while it is served on it. */
  customDomainRedirectsUntil: string | null;
  /** Whether sessions are still carried over to the domain; false after several failed checks. */
  customDomainTrusted: boolean;
  appName: string | null;
  appSubtitle: string | null;
  logo: string | null;
  icon: string | null;
  /** The workspace's own avatar style; null keeps the installation's (public config). */
  avatarStyle: string | null;
  /** Where the workspace's tickets open; null keeps the installation's (public config). */
  ticketOpenMode: string | null;
  /** Days a resolved ticket stays reopenable by its customer writing to it; 0: never. */
  reopenWindowDays: number;
  /** Whether the caller owns it: only the owner (or a system admin) can delete it. */
  isOwner: boolean;
  ticketReference: { style: string; prefix: string };
  /** Members in each role, for whoever may see the members; null for the rest. */
  memberCounts: WorkspaceMemberCounts | null;
  /** Whether it sends email from its own sender: whoever invites needs to know if invitations go out (its settings are for its admins). */
  hasEmailSender?: boolean;
}

export class GetWorkspaceQuery implements Query<Props, WorkspaceResponse> {
  constructor(
    private readonly repository: WorkspaceRepository,
    private readonly ensurePermission: EnsureWorkspacePermission,
    private readonly mailboxRepository?: MailboxRepository,
    private readonly accountRepository?: AccountRepository,
    private readonly ticketReferenceRepository?: WorkspaceTicketReferenceRepository,
    private readonly memberRepository?: WorkspaceMemberRepository,
    private readonly emailSenders?: WorkspaceEmailSenderRepository,
    /** Left out, the workspace has every feature. */
    private readonly features?: WorkspaceFeatureFacts,
  ) {}

  async execute(props: Props): Promise<WorkspaceResponse> {
    const workspace = await this.repository.findBySlug(props.slug);
    if (!workspace) {
      throw new EntityNotFoundError('Workspace not found');
    }

    // Membership only: the public branding a non-member needs comes from /internal/resolve-domain.
    const requester = await this.ensurePermission.execute({
      workspaceId: workspace.getId(),
      userId: props.userId,
      isSystemAdmin: props.isSystemAdmin,
    });

    const mailbox = this.mailboxRepository
      ? await this.mailboxRepository.findByWorkspaceId(workspace.getId())
      : null;

    const account = workspace.accountId && this.accountRepository
      ? await this.accountRepository.findById(workspace.accountId)
      : null;

    const reference = this.ticketReferenceRepository
      ? await this.ticketReferenceRepository.findByWorkspaceId(workspace.getId())
      : null;

    const memberCounts = this.memberRepository && hasPermission(requester.role, PERMISSIONS.WORKSPACE_MEMBERS_VIEW)
      ? await this.memberRepository.countByRole(workspace.getId())
      : null;

    const unavailable = this.features ? await this.features.unavailable(workspace.getId()) : [];
    const domain = unavailable.includes(WorkspaceFeature.CUSTOM_DOMAIN) ? await this.features!.stateOf(workspace) : null;

    return {
      id: workspace.getId(),
      name: workspace.name,
      slug: workspace.slug,
      description: workspace.description,
      suspended: workspace.isSuspended(),
      suspendedReason: workspace.suspendedReason,
      palette: unavailable.includes(WorkspaceFeature.BRAND_COLORS) ? null : workspace.palette,
      savedPalette: workspace.palette,
      unavailableFeatures: unavailable,
      defaultLanguage: workspace.defaultLanguage,
      defaultLanguageChosen: workspace.defaultLanguageChosen,
      supportEmail: mailbox?.address ?? null,
      portalEnabled: workspace.portalEnabled,
      publicKbEnabled: workspace.publicKbEnabled,
      customDomain: workspace.customDomain,
      customDomainVerified: workspace.customDomainVerified,
      domainVerificationToken: workspace.domainVerificationToken,
      customDomainFailingSince: workspace.customDomainFailingSince?.toISOString() ?? null,
      customDomainRedirectsUntil: domain?.kind === 'redirects' ? domain.until.toISOString() : null,
      customDomainTrusted: isCustomDomainTrusted(workspace),
      appName: workspace.appName,
      appSubtitle: workspace.appSubtitle,
      logo: workspace.logo,
      icon: workspace.icon,
      avatarStyle: workspace.avatarStyle,
      ticketOpenMode: workspace.ticketOpenMode,
      reopenWindowDays: workspace.reopenWindowDays,
      isOwner: !!account && account.ownerId === props.userId,
      ticketReference: { style: reference?.style ?? 'sequential', prefix: reference?.prefix ?? 'TK' },
      memberCounts,
      ...(this.emailSenders && { hasEmailSender: !!(await this.emailSenders.findByWorkspaceId(workspace.getId())) }),
    };
  }
}
