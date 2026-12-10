import { claimOfCustomDomain, CUSTOM_DOMAIN_FAILURES_BEFORE_DISTRUST } from '../../../../src/workspace/domain/services/workspace-custom-domain-trust';

describe('Who may take a custom domain another workspace verified', () => {
  const holder = (over: Partial<{ id: string; deleted: boolean; checkFailures: number }> = {}) =>
    ({ id: 'ws-holder', name: 'Holder', slug: 'holder', deleted: false, checkFailures: 0, ...over });

  it('is anyone when nobody holds it, and the holder itself', () => {
    expect(claimOfCustomDomain(null, 'ws-new')).toBe('free');
    expect(claimOfCustomDomain(holder(), 'ws-holder')).toBe('own');
  });

  it('is nobody else while the holder keeps it working', () => {
    expect(claimOfCustomDomain(holder({ checkFailures: CUSTOM_DOMAIN_FAILURES_BEFORE_DISTRUST - 1 }), 'ws-new')).toBe('taken');
  });

  it('is whoever proves the DNS once the holder lost it: in the bin, or no longer pointing here', () => {
    expect(claimOfCustomDomain(holder({ deleted: true }), 'ws-new')).toBe('release');
    expect(claimOfCustomDomain(holder({ checkFailures: CUSTOM_DOMAIN_FAILURES_BEFORE_DISTRUST }), 'ws-new')).toBe('release');
  });
});
