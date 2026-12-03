import { User } from './entities/user';
import { UserAvatarSource } from './enums/user-avatar-source.enum';

/** Gets a person's picture from one place outside the helpdesk (their Matrix account, Gravatar). */
export interface AvatarFetcher {
  readonly source: UserAvatarSource;
  /** Whether they have an account there to take a picture from; asks no one outside the helpdesk. */
  linked(user: User): Promise<boolean>;
  /**
   * The picture's bytes, of at most maxBytes; null when the source has none for them. Throws when the
   * source could not be reached or answered too much.
   */
  fetch(user: User, maxBytes: number): Promise<Buffer | null>;
}

/** The Matrix fetcher, provided by the Matrix module under this token and looked up with ModuleRef. */
export const MATRIX_AVATAR_FETCHER = 'MATRIX_AVATAR_FETCHER';
