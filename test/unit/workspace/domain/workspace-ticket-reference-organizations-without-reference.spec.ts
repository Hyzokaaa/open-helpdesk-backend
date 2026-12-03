import { CountOrganizationsWithoutReference } from '../../../../src/workspace/domain/services/workspace-ticket-reference-organizations-without-reference';
import { OrganizationReferenceCoverage, OrganizationReferenceRow } from '../../../../src/workspace/domain/organization-reference-coverage';

class InMemoryCoverage implements OrganizationReferenceCoverage {
  constructor(private readonly rows: OrganizationReferenceRow[]) {}
  async organizationsOf() { return this.rows; }
}

const count = (rows: OrganizationReferenceRow[]) => new CountOrganizationsWithoutReference(new InMemoryCoverage(rows)).execute({ workspaceId: 'ws-1' });

describe('CountOrganizationsWithoutReference', () => {
  it('counts the organizations with no code and their tickets, also those with no tickets yet', async () => {
    expect(await count([
      { reference: 'IMSM', tickets: 12 },
      { reference: null, tickets: 9 },
      { reference: null, tickets: 0 },
      { reference: '', tickets: 5 },
    ])).toEqual({ count: 3, total: 4, tickets: 14 });
  });

  it('treats a code a reference could not carry as none', async () => {
    expect(await count([{ reference: 'not valid!', tickets: 2 }, { reference: 'acme', tickets: 1 }])).toEqual({ count: 1, total: 2, tickets: 2 });
  });

  it('finds nothing missing when every organization has a code, or there are none', async () => {
    expect(await count([{ reference: 'ACME', tickets: 3 }])).toEqual({ count: 0, total: 1, tickets: 0 });
    expect(await count([])).toEqual({ count: 0, total: 0, tickets: 0 });
  });
});
