import { createHmac, timingSafeEqual } from 'crypto';

/**
 * The token a script on the server sends to announce an update: derived from the installation's
 * JWT_SECRET, which the scripts read from the same environment file the backend uses. Nothing to
 * configure, and only whoever can read that file can announce one.
 */
export function updateNoticeToken(secret: string): string {
  return createHmac('sha256', secret).update('open-helpdesk update notices').digest('hex');
}

export function isUpdateNoticeToken(secret: string | undefined, token: string | undefined): boolean {
  if (!secret || !token) return false;
  const expected = Buffer.from(updateNoticeToken(secret));
  const given = Buffer.from(token);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
