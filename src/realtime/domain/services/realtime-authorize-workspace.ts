import { WorkspaceRepository } from '../../../workspace/domain/repositories/workspace.repository';
import { WorkspaceMemberRepository } from '../../../workspace/domain/repositories/workspace-member.repository';

interface AuthorizeWorkspaceChannelProps {
  /** One of the two: slug when a client asks to join, id when re-checking a joined channel. */
  workspaceSlug?: string;
  workspaceId?: string;
  userId: string;
  isSystemAdmin: boolean;
}

/**
 * Decides whether a user may listen to a workspace's live events: members and system admins.
 * Returns the workspace id the channel is keyed by, or null.
 */
export class AuthorizeWorkspaceChannel {
  constructor(
    private readonly workspaceRepository: WorkspaceRepository,
    private readonly memberRepository: WorkspaceMemberRepository,
  ) {}

  async execute(props: AuthorizeWorkspaceChannelProps): Promise<string | null> {
    const workspace = props.workspaceId
      ? await this.workspaceRepository.findByIdIncludingSuspended(props.workspaceId)
      : props.workspaceSlug
        // An old slug too: a tab opened before a rename keeps its live updates (membership is checked below)
        ? await this.workspaceRepository.findBySlugOrAlias(props.workspaceSlug)
        : null;
    if (!workspace) return null;

    const workspaceId = workspace.getId();
    if (props.isSystemAdmin) return workspaceId;
    // A suspended workspace is off for its members, live updates included
    if (workspace.isSuspended()) return null;

    // A member suspended in the workspace has no access to it, as in the app
    const member = await this.memberRepository.findByWorkspaceAndUser(workspaceId, props.userId);
    return member && !member.suspended ? workspaceId : null;
  }
}
