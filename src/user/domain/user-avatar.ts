/** The largest avatar kept, uploaded or imported. */
export const AVATAR_MAX_BYTES = 1024 * 1024;

/** The image types an avatar may be, with the extension it is stored under. */
const AVATAR_EXTENSIONS: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
};

export const AVATAR_MIME_TYPES = Object.keys(AVATAR_EXTENSIONS);

export function avatarExtension(mimeType: string): string {
  return AVATAR_EXTENSIONS[mimeType] ?? '.png';
}

/** Where a user's avatar is stored: one per user, whatever it was made from. */
export function avatarStorageKey(userId: string, mimeType: string): string {
  return `users/${userId}/avatar${avatarExtension(mimeType)}`;
}

/**
 * The avatar type of an image, read from its first bytes rather than taken from the server that
 * sent it (servers label media loosely, e.g. image/jpg); null when it is none of the types kept.
 */
export function detectAvatarType(bytes: Buffer): string | null {
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}
