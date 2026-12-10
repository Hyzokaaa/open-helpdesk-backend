import { Query } from '../../../shared/domain/query';
import { StorageService } from '../../../shared/domain/storage-service';
import { AccessDeniedError } from '../../../shared/domain/errors';
import { UserRepository } from '../../domain/repositories/user.repository';
import { USER_LOOKUP_MAX } from '../../domain/user-directory';

export interface UserLookupItem {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl: string | null;
  isActive: boolean;
}

interface Props {
  search: string;
  limit?: number;
  requestingUserIsAdmin: boolean;
}

/** People matching what was typed in a picker: a few, the closest first. System administrators only. */
export class LookupUsersQuery implements Query<Props, UserLookupItem[]> {
  constructor(
    private readonly repository: UserRepository,
    private readonly storage?: StorageService,
  ) {}

  async execute(props: Props): Promise<UserLookupItem[]> {
    if (!props.requestingUserIsAdmin) throw new AccessDeniedError('Only system admins can look up users');
    const search = props.search.trim().slice(0, 200);
    if (!search) return [];
    const limit = Math.min(USER_LOOKUP_MAX, Math.max(1, props.limit ?? 10));
    const users = await this.repository.lookup(search, limit);
    return Promise.all(users.map(async (u) => ({
      id: u.getId(),
      firstName: u.firstName,
      lastName: u.lastName,
      email: u.email,
      avatarUrl: u.avatarKey && this.storage ? await this.storage.getPresignedUrl(u.avatarKey) : null,
      isActive: u.isActive,
    })));
  }
}
