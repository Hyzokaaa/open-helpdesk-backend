import { StorageService } from '../../../shared/domain/storage-service';
import { UserRepository } from '../repositories/user.repository';
import { UserSummary } from './user-summarize';

export interface UserSummaryWithPhoto extends UserSummary {
  /** Signed link to the profile photo; null for the generated avatar. */
  avatarUrl: string | null;
}

/**
 * Names and photos of a set of users in one lookup, each photo signed once however often the user
 * appears. For the team's screens (a ticket's assignee on the board); never an email.
 */
export class SummarizeUsersWithPhoto {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly storage?: StorageService,
  ) {}

  async execute(ids: (string | null | undefined)[]): Promise<Map<string, UserSummaryWithPhoto>> {
    const unique = [...new Set(ids.filter((id): id is string => !!id))];
    if (unique.length === 0) return new Map();
    const users = await this.userRepository.findByIds(unique);
    const entries = await Promise.all(users.map(async (user): Promise<[string, UserSummaryWithPhoto]> => [
      user.getId(),
      {
        id: user.getId(),
        firstName: user.firstName,
        lastName: user.lastName,
        avatarUrl: user.avatarKey && this.storage ? await this.storage.getPresignedUrl(user.avatarKey) : null,
      },
    ]));
    return new Map(entries);
  }
}
