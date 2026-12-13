import { EmailHeaders } from './automatic-email';

/**
 * Whether the server that received the email vouches for its sender: the topmost
 * Authentication-Results (the one the receiving server adds; those below may come from the sender
 * themselves) says DMARC passed, or a DKIM signature of the From's domain did.
 *
 * Without this, anyone can write an agent's address in From. It decides what only an agent's email
 * may do, such as opening a ticket on someone's behalf from a forward.
 */
export function senderAuthenticated(headers: EmailHeaders, fromAddress: string): boolean {
  const results = headers.get('authentication-results')?.[0];
  if (!results) return false;
  if (/\bdmarc\s*=\s*pass\b/i.test(results)) return true;
  const fromDomain = fromAddress.split('@')[1]?.toLowerCase();
  if (!fromDomain) return false;
  // Each "dkim=pass ... header.d=example.com", up to the next method
  for (const [, part] of results.matchAll(/\bdkim\s*=\s*pass\b([^;]*)/gi)) {
    const signer = /header\.d\s*=\s*([A-Za-z0-9.-]+)/i.exec(part)?.[1]?.toLowerCase();
    if (signer && (fromDomain === signer || fromDomain.endsWith(`.${signer}`))) return true;
  }
  return false;
}
