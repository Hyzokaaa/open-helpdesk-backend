import { Query } from '../../../shared/domain/query';
import { SortOptions } from '../../../shared/domain/sort-options';
import { AccountRepository } from '../../../account/domain/repositories/account.repository';
import { UserRepository } from '../../../user/domain/repositories/user.repository';
import { WorkspaceMemberRepository } from '../../domain/repositories/workspace-member.repository';
import { WorkspaceRepository } from '../../domain/repositories/workspace.repository';

interface Props {
  userId: string;
  isSystemAdmin?: boolean;
  sort?: SortOptions;
}

export interface WorkspaceListItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  // Null when a system admin sees a workspace they are not a member of
  role: string | null;
  ownerName?: string;
  palette: string | null;
  customDomain: string | null;
  customDomainVerified: boolean;
  // Only in the system administrators' list
  logo?: string | null;
  icon?: string | null;
  memberCount?: number;
  ticketCount?: number;
  createdAt?: string | null;
  /** Turned off by a system administrator: members see that it is, and why, instead of its content. */
  suspended: boolean;
  suspendedReason: string | null;
  /** Suspended because its owner was (system administrators' list only). */
  suspendedWithOwner?: boolean;
}

export class ListWorkspacesQuery implements Query<Props, WorkspaceListItem[]> {
  constructor(
    private readonly memberRepository: WorkspaceMemberRepository,
    private readonly workspaceRepository: WorkspaceRepository,
    private readonly accountRepository?: AccountRepository,
    private readonly userRepository?: UserRepository,
  ) {}

  async execute(props: Props): Promise<WorkspaceListItem[]> {
    if (props.isSystemAdmin) {
      const allWorkspaces = await this.workspaceRepository.findAll(props.sort, true);
      const stats = await this.workspaceRepository.findListStats(allWorkspaces.map((w) => w.getId()));
      const result: WorkspaceListItem[] = [];
      for (const workspace of allWorkspaces) {
        const membership = await this.memberRepository.findByWorkspaceAndUser(workspace.getId(), props.userId);
        let ownerName: string | undefined;
        if (workspace.accountId && this.accountRepository && this.userRepository) {
          const account = await this.accountRepository.findById(workspace.accountId);
          if (account) {
            const owner = await this.userRepository.findById(account.ownerId);
            if (owner) ownerName = `${owner.firstName} ${owner.lastName}`;
          }
        }
        result.push({
          id: workspace.getId(),
          name: workspace.name,
          slug: workspace.slug,
          description: workspace.description,
          role: membership?.role ?? null,
          ownerName,
          palette: workspace.palette,
          customDomain: workspace.customDomain,
          customDomainVerified: workspace.customDomainVerified,
          logo: workspace.logo,
          icon: workspace.icon,
          memberCount: stats.get(workspace.getId())?.memberCount ?? 0,
          ticketCount: stats.get(workspace.getId())?.ticketCount ?? 0,
          createdAt: stats.get(workspace.getId())?.createdAt?.toISOString() ?? null,
          suspended: workspace.isSuspended(),
          suspendedReason: workspace.suspendedReason,
          suspendedWithOwner: workspace.suspendedWithOwner,
        });
      }
      return result;
    }

    const memberships = await this.memberRepository.findByUserId(props.userId);

    const workspaces: WorkspaceListItem[] = [];
    for (const membership of memberships) {
      // A workspace that suspended them is not theirs to open until it lets them back in
      if (membership.suspended) continue;
      // A suspended one is listed, marked, so its members see why they cannot open it
      const workspace = await this.workspaceRepository.findByIdIncludingSuspended(membership.workspaceId);
      if (workspace) {
        workspaces.push({
          id: workspace.getId(),
          name: workspace.name,
          slug: workspace.slug,
          description: workspace.description,
          role: membership.role,
          palette: workspace.palette,
          customDomain: workspace.customDomain,
          customDomainVerified: workspace.customDomainVerified,
          suspended: workspace.isSuspended(),
          suspendedReason: workspace.suspendedReason,
        });
      }
    }

    return workspaces;
  }
}
