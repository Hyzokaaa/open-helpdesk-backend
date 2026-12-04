import type { UserSignupSource } from '../../../user/domain/user-signup-source';
import { Query } from '../../../shared/domain/query';
import { EntityNotFoundError } from '../../../shared/domain/errors';
import { UserRepository } from '../../../user/domain/repositories/user.repository';
import { WorkspaceMemberRepository } from '../../domain/repositories/workspace-member.repository';
import { WorkspaceRepository } from '../../domain/repositories/workspace.repository';
import { StorageService } from '../../../shared/domain/storage-service';
import { PreferenceValues, preferencesOf } from '../../domain/services/workspace-member-update-preferences';

/** A person as a system admin edits them: their account, their preferences and where they work. */
export interface AdminUserDetailResponse {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl: string | null;
  createdAt: string | null;
  signupMethod: string | null;
  signupSource: UserSignupSource | null;
  isActive: boolean;
  /** Why a system administrator suspended them; null unless suspended. */
  suspendedReason: string | null;
  isSystemAdmin: boolean;
  isEmailVerified: boolean;
  emailsDisabled: boolean;
  preferences: PreferenceValues;
  /** `suspended`: their membership there is; `workspaceSuspended`: the whole workspace is. */
  workspaces: { id: string; name: string; slug: string; role: string; suspended: boolean; workspaceSuspended: boolean }[];
}

export class GetAdminUserDetailQuery implements Query<{ userId: string }, AdminUserDetailResponse> {
  constructor(
    private readonly users: UserRepository,
    private readonly members: WorkspaceMemberRepository,
    private readonly workspaces: WorkspaceRepository,
    private readonly storage?: StorageService,
  ) {}

  async execute(props: { userId: string }): Promise<AdminUserDetailResponse> {
    const user = await this.users.findById(props.userId);
    if (!user) throw new EntityNotFoundError('User not found');

    const memberships = await this.members.findByUserId(props.userId);
    const workspaces = (await Promise.all(memberships.map(async (m) => {
      const workspace = await this.workspaces.findByIdIncludingSuspended(m.workspaceId);
      // A deleted workspace keeps its rows until it is purged: it is not where they work any more
      return workspace && !workspace.deletedAt ? { id: workspace.getId(), name: workspace.name, slug: workspace.slug, role: m.role, suspended: m.suspended, workspaceSuspended: workspace.isSuspended() } : null;
    }))).filter((w): w is NonNullable<typeof w> => w !== null);

    return {
      id: user.getId(),
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      avatarUrl: user.avatarKey && this.storage ? await this.storage.getPresignedUrl(user.avatarKey) : null,
      createdAt: user.createdAt ? user.createdAt.toISOString() : null,
      signupMethod: user.signupMethod,
      signupSource: user.signupSource,
      isActive: user.isActive,
      suspendedReason: user.suspendedReason,
      isSystemAdmin: user.isSystemAdmin,
      isEmailVerified: user.isEmailVerified,
      emailsDisabled: user.emailsDisabled,
      preferences: preferencesOf(user),
      workspaces: workspaces.sort((a, b) => a.name.localeCompare(b.name)),
    };
  }
}
