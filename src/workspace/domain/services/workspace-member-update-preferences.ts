import { UserRepository } from '../../../user/domain/repositories/user.repository';
import { UpdateUserProfile } from '../../../user/domain/services/user-update-profile';
import { WorkspaceMemberRepository } from '../repositories/workspace-member.repository';
import { EnsureWorkspaceManagesMember } from './workspace-member-ensure-managed';

/** A person's own preferences as an admin may set them; each left out stays as it is. */
export interface MemberPreferences {
  language?: string;
  timezone?: string;
  dateFormat?: string;
  /** One of the modes, or null for each workspace's choice. */
  ticketOpenMode?: unknown;
}

/** What the audit log keeps of them, before and after. */
export interface PreferenceValues {
  language: string;
  timezone: string;
  dateFormat: string;
  ticketOpenMode: string | null;
}

export const preferencesOf = (user: { language: string; timezone: string; dateFormat: string; ticketOpenMode: string | null }): PreferenceValues => ({
  language: user.language,
  timezone: user.timezone,
  dateFormat: user.dateFormat,
  ticketOpenMode: user.ticketOpenMode,
});

interface Props extends MemberPreferences {
  workspaceId: string;
  userId: string;
  /** Who asks is an installation admin: the rule does not stop them. */
  actorIsSystemAdmin?: boolean;
}

/**
 * A workspace's admin changes a member's preferences, only when the workspace is the one place
 * that person belongs to and they hold no authority anywhere (see workspaceManagesPerson). The
 * values are checked as when the person changes them.
 */
export class UpdateMemberPreferences {
  constructor(
    private readonly members: WorkspaceMemberRepository,
    private readonly users: UserRepository,
  ) {}

  async execute(props: Props): Promise<{ before: PreferenceValues; after: PreferenceValues }> {
    const user = await new EnsureWorkspaceManagesMember(this.members, this.users).execute(props);

    const before = preferencesOf(user);
    const saved = await new UpdateUserProfile(this.users).execute({
      userId: props.userId,
      language: props.language,
      timezone: props.timezone,
      dateFormat: props.dateFormat,
      ticketOpenMode: props.ticketOpenMode,
    });
    return { before, after: preferencesOf(saved) };
  }
}
