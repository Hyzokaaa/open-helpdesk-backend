import type { UserSignupSource } from '../../../user/domain/user-signup-source';
import { Query } from '../../../shared/domain/query';
import { EntityNotFoundError } from '../../../shared/domain/errors';
import { StorageService } from '../../../shared/domain/storage-service';
import { UserRepository } from '../../../user/domain/repositories/user.repository';
import { WorkspaceMemberRepository } from '../../domain/repositories/workspace-member.repository';
import { EmailsDisabledReason } from '../../domain/entities/workspace-member';
import { PersonLockReason, personLockReason } from '../../domain/member-preferences-scope';
import { PreferenceValues, preferencesOf } from '../../domain/services/workspace-member-update-preferences';

interface Props {
  workspaceId: string;
  userId: string;
  /** The one looking is an installation admin: nothing of the person is out of their reach. */
  viewerIsSystemAdmin?: boolean;
}

/** A member as their workspace's admin edits them: what is theirs here, and what they may change. */
export interface MemberDetailResponse {
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl: string | null;
  role: string;
  organizationId: string | null;
  emailsDisabled: boolean;
  emailsDisabledReason: EmailsDisabledReason | null;
  /** Suspended in this workspace: no access and no emails from it until let back in. */
  suspended: boolean;
  /** The kinds of customer email stopped for them (a contact). */
  mutedCustomerNotices: string[];
  /** The team's notes about them. */
  notes: string | null;
  /** A contact the helpdesk made from an email, not someone who signed up. */
  autoCreated: boolean;
  isSystemAdmin: boolean;
  joinedAt: string | null;
  signupMethod: string | null;
  signupSource: UserSignupSource | null;
  /** In how many other workspaces they are: why their name or preferences may be out of reach. */
  otherWorkspaces: number;
  preferences: PreferenceValues;
  /** Their name is the workspace's to change: a contact made by email that belongs only here. */
  canEditName: boolean;
  /** Why their preferences and sign-in email are not the workspace's to change; null when they are. */
  lockReason: PersonLockReason | null;
  canEditPreferences: boolean;
}

export class GetMemberDetailQuery implements Query<Props, MemberDetailResponse> {
  constructor(
    private readonly members: WorkspaceMemberRepository,
    private readonly users: UserRepository,
    private readonly storage?: StorageService,
  ) {}

  async execute(props: Props): Promise<MemberDetailResponse> {
    const memberships = await this.members.findByUserId(props.userId);
    const member = memberships.find((m) => m.workspaceId === props.workspaceId);
    const user = member ? await this.users.findById(props.userId) : null;
    if (!member || !user) throw new EntityNotFoundError('User not found');
    const lockReason = props.viewerIsSystemAdmin ? null : personLockReason(memberships, props.workspaceId, user.isSystemAdmin);

    return {
      userId: props.userId,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      avatarUrl: user.avatarKey && this.storage ? await this.storage.getPresignedUrl(user.avatarKey) : null,
      role: member.role,
      organizationId: member.organizationId,
      emailsDisabled: member.emailsDisabled,
      emailsDisabledReason: member.emailsDisabledReason,
      suspended: member.suspended,
      mutedCustomerNotices: member.mutedCustomerNotices,
      notes: member.notes,
      autoCreated: user.autoCreated,
      isSystemAdmin: user.isSystemAdmin,
      joinedAt: member.joinedAt ? member.joinedAt.toISOString() : null,
      signupMethod: user.signupMethod,
      signupSource: user.signupSource,
      otherWorkspaces: memberships.length - 1,
      preferences: preferencesOf(user),
      canEditName: lockReason === null,
      lockReason,
      canEditPreferences: lockReason === null,
    };
  }
}
