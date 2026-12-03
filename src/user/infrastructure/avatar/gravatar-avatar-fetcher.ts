import { createHash } from 'crypto';
import { AvatarFetcher } from '../../domain/avatar-fetcher';
import { User } from '../../domain/entities/user';
import { UserAvatarSource } from '../../domain/enums/user-avatar-source.enum';
import { AvatarHttpGet, downloadAvatar, publicAvatarHttpGet } from './avatar-download';

const isGravatarHost = (host: string) => host === 'gravatar.com' || host.endsWith('.gravatar.com');

/** Gravatar's address for an email: its SHA-256, and 404 instead of a made-up image when there is none. */
export function gravatarUrl(email: string): string {
  const hash = createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
  return `https://gravatar.com/avatar/${hash}?s=256&d=404`;
}

/**
 * The image Gravatar keeps for the person's email. Asking tells Gravatar a hash of that email, so
 * it is only ever asked when the person imports from it themselves.
 */
export class GravatarAvatarFetcher implements AvatarFetcher {
  readonly source = UserAvatarSource.GRAVATAR;

  constructor(private readonly get: AvatarHttpGet = publicAvatarHttpGet) {}

  async linked(): Promise<boolean> {
    return true;
  }

  fetch(user: User, maxBytes: number): Promise<Buffer | null> {
    return downloadAvatar(gravatarUrl(user.email), isGravatarHost, maxBytes, this.get);
  }
}
