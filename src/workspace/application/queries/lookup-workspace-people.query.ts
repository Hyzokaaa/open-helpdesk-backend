import { Query } from '../../../shared/domain/query';
import { StorageService } from '../../../shared/domain/storage-service';
import { PERMISSIONS } from '../../domain/permissions';
import { EnsureWorkspacePermission } from '../../domain/services/workspace-ensure-permission';
import { WorkspaceMemberRepository } from '../../domain/repositories/workspace-member.repository';
import { PEOPLE_LOOKUP_MAX, WorkspacePersonEntry } from '../../domain/workspace-people';
import { StaffLookupItem } from './lookup-workspace-staff.query';

interface Props {
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
  /** What was typed: name or email, any role, contacts first. */
  search?: string;
  /** An exact email instead: whether it already belongs to someone in the workspace. */
  email?: string;
  limit?: number;
}

/** A person of the workspace as a picker shows them, with their role. */
export type PersonLookupItem = StaffLookupItem;

/**
 * Anyone in the workspace, for contact pickers (organization members) and for "on behalf of", which
 * asks by exact email: the staff come too, with their role, so an agent is not taken for a new contact.
 */
export class LookupWorkspacePeopleQuery implements Query<Props, PersonLookupItem[]> {
  constructor(
    private readonly memberRepository: WorkspaceMemberRepository,
    private readonly ensurePermission: EnsureWorkspacePermission,
    private readonly storage?: StorageService,
  ) {}

  async execute(props: Props): Promise<PersonLookupItem[]> {
    await this.ensurePermission.execute({
      workspaceId: props.workspaceId,
      userId: props.userId,
      permission: PERMISSIONS.WORKSPACE_MEMBERS_VIEW,
      isSystemAdmin: props.isSystemAdmin,
    });
    let found: WorkspacePersonEntry[];
    if (props.email !== undefined) {
      const person = props.email.trim() ? await this.memberRepository.findPersonByEmail(props.workspaceId, props.email) : null;
      found = person ? [person] : [];
    } else {
      const limit = Math.min(PEOPLE_LOOKUP_MAX, Math.max(1, props.limit ?? PEOPLE_LOOKUP_MAX));
      found = await this.memberRepository.lookupPeople(props.workspaceId, (props.search ?? '').slice(0, 200), limit);
    }
    return Promise.all(found.map(async (p) => ({
      userId: p.userId,
      firstName: p.firstName,
      lastName: p.lastName,
      email: p.email,
      role: p.role,
      avatarUrl: p.avatarKey && this.storage ? await this.storage.getPresignedUrl(p.avatarKey) : null,
    })));
  }
}
