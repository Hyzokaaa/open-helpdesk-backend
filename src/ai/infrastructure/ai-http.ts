import { privateNetworkUrlsAllowed } from '../../shared/infrastructure/private-network';
import { publicHttpRequest } from '../../shared/infrastructure/public-http-request';

export interface AiHttpResponse {
  status: number;
  body: string;
}

/** Posts JSON to a provider and returns its answer as text. */
export type AiHttpPost = (url: string, headers: Record<string, string>, body: string) => Promise<AiHttpResponse>;

const TIMEOUT_MS = 60_000;

/**
 * The way to reach a provider. On an installation that forbids private addresses
 * (ALLOW_PRIVATE_NETWORK_URLS=false), a typed address cannot make the server call its own network.
 */
export function aiHttpPost(env: NodeJS.ProcessEnv = process.env): AiHttpPost {
  if (!privateNetworkUrlsAllowed(env)) {
    return async (url, headers, body) => {
      const res = await publicHttpRequest(url, { method: 'POST', headers, body, timeoutMs: TIMEOUT_MS, maxBytes: 2 * 1024 * 1024 });
      return { status: res.status, body: res.body.toString('utf8') };
    };
  }
  return async (url, headers, body) => {
    const res = await fetch(url, { method: 'POST', headers, body, signal: AbortSignal.timeout(TIMEOUT_MS) });
    return { status: res.status, body: await res.text() };
  };
}

/** Reads a provider's answer to a GET, such as its list of models. */
export type AiHttpGet = (url: string, headers: Record<string, string>) => Promise<AiHttpResponse>;

/** A model list can be long (OpenRouter's describes hundreds of models), so it may be larger than an answer. */
const LIST_MAX_BYTES = 8 * 1024 * 1024;
const LIST_TIMEOUT_MS = 20_000;

/** Like aiHttpPost: a typed address cannot reach the server's own network when that is forbidden. */
export function aiHttpGet(env: NodeJS.ProcessEnv = process.env): AiHttpGet {
  if (!privateNetworkUrlsAllowed(env)) {
    return async (url, headers) => {
      const res = await publicHttpRequest(url, { method: 'GET', headers, timeoutMs: LIST_TIMEOUT_MS, maxBytes: LIST_MAX_BYTES });
      return { status: res.status, body: res.body.toString('utf8') };
    };
  }
  return async (url, headers) => {
    const res = await fetch(url, { method: 'GET', headers, signal: AbortSignal.timeout(LIST_TIMEOUT_MS) });
    return { status: res.status, body: await res.text() };
  };
}
