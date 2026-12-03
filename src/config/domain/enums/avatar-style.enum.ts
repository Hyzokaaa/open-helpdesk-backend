/**
 * How people without a photo are drawn: a plain grey figure, their initials, or a generated
 * openblobs avatar. A photo always wins over any of them.
 */
export enum AvatarStyle {
  GRAY = 'gray',
  INITIALS = 'initials',
  BLOBS = 'blobs',
}

/** What an installation that never chose shows: the generated blobs, as before the setting existed. */
export const DEFAULT_AVATAR_STYLE = AvatarStyle.BLOBS;
