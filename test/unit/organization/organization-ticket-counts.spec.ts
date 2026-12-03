import { organizationNeedsReference } from '../../../src/organization/domain/organization-ticket-counts';

describe('organizationNeedsReference', () => {
  it('flags an organization with no usable code when references carry the organization', () => {
    expect(organizationNeedsReference(null, true)).toBe(true);
    expect(organizationNeedsReference('', true)).toBe(true);
    expect(organizationNeedsReference('not valid!', true)).toBe(true);
    expect(organizationNeedsReference('acme', true)).toBe(false);
  });

  it('never flags one when references do not carry the organization', () => {
    expect(organizationNeedsReference(null, false)).toBe(false);
  });
});
