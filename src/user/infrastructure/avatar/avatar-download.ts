import { publicHttpRequest } from '../../../shared/infrastructure/public-http-request';

/** Per request: someone may be waiting on their settings, so a slow service is given up soon. */
export const AVATAR_TIMEOUT_MS = 5_000;
/** Image services send a CDN address now and then; past these, the source is given up. */
const MAX_REDIRECTS = 2;

export interface AvatarHttpResponse {
  status: number;
  location: string | null;
  body: Buffer;
}

/** One GET, never following redirects, refusing private addresses and answers over maxBytes. */
export type AvatarHttpGet = (url: string, options: { timeoutMs: number; maxBytes: number }) => Promise<AvatarHttpResponse>;

export const publicAvatarHttpGet: AvatarHttpGet = async (url, options) => {
  const response = await publicHttpRequest(url, { method: 'GET', headers: { accept: 'image/*' }, ...options });
  const location = [response.headers.location].flat()[0] ?? null;
  return { status: response.status, location, body: response.body };
};

/**
 * The bytes at that https URL, following a redirect only to a host the source allows too. Null when
 * the service says it has no such picture (404 or 410); throws for anything else but a 200 within
 * the limits.
 */
export async function downloadAvatar(
  url: string,
  allowHost: (host: string) => boolean,
  maxBytes: number,
  get: AvatarHttpGet = publicAvatarHttpGet,
): Promise<Buffer | null> {
  let target = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const parsed = new URL(target);
    if (parsed.protocol !== 'https:' || !allowHost(parsed.hostname.toLowerCase())) {
      throw new Error(`Not an address of the picture's service: ${parsed.host}`);
    }
    const response = await get(parsed.toString(), { timeoutMs: AVATAR_TIMEOUT_MS, maxBytes });
    if (response.status >= 300 && response.status < 400 && response.location) {
      target = new URL(response.location, parsed).toString();
      continue;
    }
    if (response.status === 404 || response.status === 410) return null;
    if (response.status !== 200) throw new Error(`The picture's service answered ${response.status}`);
    return response.body;
  }
  throw new Error('Too many redirects');
}
