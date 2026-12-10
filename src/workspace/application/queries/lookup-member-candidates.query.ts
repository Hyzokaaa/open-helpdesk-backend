import { Query } from '../../../shared/domain/query';
import { LookupUsersQuery, UserLookupItem } from '../../../user/application/queries/lookup-users.query';
import { USER_LOOKUP_MAX } from '../../../user/domain/user-directory';
import { WorkspaceMemberRepository } from '../../domain/repositories/workspace-member.repository';

interface Props {
  workspaceId: string;
  search: string;
  limit?: number;
  requestingUserIsAdmin: boolean;
}

/**
 * People of the installation who could be added to the workspace, matching what was typed: those
 * already in it (staff or contacts) are left out. System administrators only, as adding is.
 */
export class LookupMemberCandidatesQuery implements Query<Props, UserLookupItem[]> {
  constructor(
    private readonly lookupUsers: LookupUsersQuery,
    private readonly memberRepository: WorkspaceMemberRepository,
  ) {}

  async execute(props: Props): Promise<UserLookupItem[]> {
    // As many as a lookup gives, so that leaving out the members still fills the list
    const found = await this.lookupUsers.execute({ search: props.search, limit: USER_LOOKUP_MAX, requestingUserIsAdmin: props.requestingUserIsAdmin });
    const members = new Set((await this.memberRepository.findByWorkspaceAndUsers(props.workspaceId, found.map((u) => u.id))).map((m) => m.userId));
    return found.filter((u) => !members.has(u.id)).slice(0, Math.min(USER_LOOKUP_MAX, Math.max(1, props.limit ?? 10)));
  }
}
