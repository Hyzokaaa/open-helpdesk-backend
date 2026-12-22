import { setDefaultAutoSelectFamilyAttemptTimeout } from 'net';

/**
 * How long each address of a host may take to connect before the next one is tried. Node tries a
 * host's addresses one after another (autoSelectFamily, on by default) and abandons each after 500 ms
 * by default: on a slow network, with an unreachable IPv6 address among them, outgoing connections
 * failed with ETIMEDOUT after about a second although they would have connected. An address that is
 * really unreachable still fails at once, so the longer budget only waits for slow connections.
 */
export const CONNECT_ATTEMPT_TIMEOUT_MS = 5_000;

/**
 * Process-wide default for every outgoing connection (http, https, fetch, sockets). Call it once at
 * startup, before the app is created.
 */
export function applyNetworkDefaults(): void {
  setDefaultAutoSelectFamilyAttemptTimeout(CONNECT_ATTEMPT_TIMEOUT_MS);
}
