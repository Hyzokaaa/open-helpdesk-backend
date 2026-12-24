import { MatrixBotRepository } from '../repositories/matrix-bot.repository';
import { MATRIX_TEAM_ROLES } from './matrix-direct-bot-find';
import { ResolveMatrixBot } from './matrix-bot-resolve';
import { PERMISSIONS, hasPermission } from '../../../workspace/domain/permissions';
import { WorkspaceMemberRepository } from '../../../workspace/domain/repositories/workspace-member.repository';
import { WorkspaceRepository } from '../../../workspace/domain/repositories/workspace.repository';

export interface MatrixWorkspaceWithoutBot {
  slug: string;
  name: string;
  /** Whether the user manages its settings, so they can connect its bot themselves. */
  canSetUp: boolean;
}

/**
 * The workspaces of a user's team that no bot writes for: neither their own nor the installation's.
 * Their tickets never reach the user on Matrix, whatever the user's preferences say, so the user is
 * told which ones and where a bot can be connected. Not those where they are a customer: they cannot
 * do anything about it there, and still hear of their tickets in the app and by email.
 */
export class FindMatrixWorkspacesWithoutBot {
  constructor(
    private readonly botRepository: MatrixBotRepository,
    private readonly memberRepository: WorkspaceMemberRepository,
    private readonly workspaceRepository: WorkspaceRepository,
  ) {}

  async execute(userId: string): Promise<MatrixWorkspaceWithoutBot[]> {
    const memberships = (await this.memberRepository.findByUserId(userId)).filter((m) => MATRIX_TEAM_ROLES.has(m.role));
    const resolve = new ResolveMatrixBot(this.botRepository);
    const found: MatrixWorkspaceWithoutBot[] = [];
    for (const membership of memberships) {
      if (await resolve.execute(membership.workspaceId)) continue;
      const workspace = await this.workspaceRepository.findById(membership.workspaceId);
      // A suspended workspace sends nothing anyway: nothing to set up there
      if (!workspace || workspace.isSuspended()) continue;
      found.push({ slug: workspace.slug, name: workspace.name, canSetUp: hasPermission(membership.role, PERMISSIONS.WORKSPACE_SETTINGS_MANAGE) });
    }
    return found.sort((a, b) => a.name.localeCompare(b.name));
  }
}
