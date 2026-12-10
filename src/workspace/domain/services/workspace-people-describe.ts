import { StorageService } from '../../../shared/domain/storage-service';
import { WorkspaceMemberRepository } from '../repositories/workspace-member.repository';
import { WorkspacePersonView } from '../workspace-people';

/**
 * The people a response mentions, by id, read at once: name, email, role and photo (each signed once).
 * Who is no longer in the workspace is left out, so the screen says it does not find them.
 */
export class DescribeWorkspacePeople {
  constructor(
    private readonly memberRepository: WorkspaceMemberRepository,
    private readonly storage?: StorageService,
  ) {}

  /** `withEmail` false for a customer: the people come without their address. */
  async execute(workspaceId: string, userIds: (string | null | undefined)[], { withEmail = true }: { withEmail?: boolean } = {}): Promise<Record<string, WorkspacePersonView>> {
    const unique = [...new Set(userIds.filter((id): id is string => !!id))];
    const found = await this.memberRepository.findPeople(workspaceId, unique);
    const entries = await Promise.all(found.map(async (p): Promise<[string, WorkspacePersonView]> => [p.userId, {
      userId: p.userId,
      firstName: p.firstName,
      lastName: p.lastName,
      email: withEmail ? p.email : null,
      role: p.role,
      avatarUrl: p.avatarKey && this.storage ? await this.storage.getPresignedUrl(p.avatarKey) : null,
      organizationName: p.organizationName ?? null,
    }]));
    return Object.fromEntries(entries);
  }
}
