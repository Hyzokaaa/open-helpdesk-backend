import { createHash } from 'node:crypto';

/**
 * What marks an email as already read: its Message-ID, or, when the sender left it out (scripts,
 * monitors, badly set up servers), a fingerprint of the whole message as the server keeps it, so
 * the next poll does not open the same ticket again. Null only for a message with neither.
 */
export function processedEmailKey(messageId: string | null | undefined, raw: string): string | null {
  const id = messageId?.trim();
  if (id) return id;
  if (!raw) return null;
  return `sha256:${createHash('sha256').update(raw).digest('hex')}`;
}
