import { Query } from '../../../shared/domain/query';
import { WorkspaceMemberRepository } from '../../domain/repositories/workspace-member.repository';
import { FeatureCheck } from '../../domain/workspace-features';
import { effectivePalette } from '../../domain/workspace-effective-palette';
import { WorkspaceRepository } from '../../domain/repositories/workspace.repository';

interface Props {
  userId: string;
}

export interface WorkspaceListItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  /** Null in the system administrators' directory for a workspace they are not a member of. */
  role: string | null;
  ownerName?: string;
  /** The colours it is shown in; null for the default ones. */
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

/**
 * The workspaces of the person asking: those they are a member of, for everyone, system
 * administrators too (their directory of every workspace is ListWorkspaceDirectoryQuery), newest first.
 */
export class ListWorkspacesQuery implements Query<Props, WorkspaceListItem[]> {
  constructor(
    private readonly memberRepository: WorkspaceMemberRepository,
    private readonly workspaceRepository: WorkspaceRepository,
    private readonly features: FeatureCheck,
  ) {}

  async execute(props: Props): Promise<WorkspaceListItem[]> {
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
          palette: await effectivePalette(this.features, workspace),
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
