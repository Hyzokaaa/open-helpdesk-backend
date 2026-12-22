import { getDefaultAutoSelectFamilyAttemptTimeout, setDefaultAutoSelectFamilyAttemptTimeout } from 'net';
import { applyNetworkDefaults, CONNECT_ATTEMPT_TIMEOUT_MS } from '../../../src/shared/infrastructure/network-defaults';

describe('applyNetworkDefaults', () => {
  const original = getDefaultAutoSelectFamilyAttemptTimeout();
  afterAll(() => setDefaultAutoSelectFamilyAttemptTimeout(original));

  it('raises the per-address connect timeout above the 500 ms Node default', () => {
    applyNetworkDefaults();
    expect(getDefaultAutoSelectFamilyAttemptTimeout()).toBe(CONNECT_ATTEMPT_TIMEOUT_MS);
  });
});
