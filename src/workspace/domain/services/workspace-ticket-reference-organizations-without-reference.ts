import { normalizeReferenceCode } from '../../../shared/domain/reference-code';
import { OrganizationReferenceCoverage } from '../organization-reference-coverage';

export interface OrganizationsWithoutReference {
  /** Organizations with no usable code: their tickets carry no organization in the reference. */
  count: number;
  /** All the workspace's organizations. */
  total: number;
  /** Tickets of the organizations with no code. */
  tickets: number;
}

/**
 * Which organizations a reference with the organization in it cannot name yet. A code that is not
 * a valid reference code counts as none, as it does when a ticket's reference is made.
 */
export class CountOrganizationsWithoutReference {
  constructor(private readonly coverage: OrganizationReferenceCoverage) {}

  async execute(props: { workspaceId: string }): Promise<OrganizationsWithoutReference> {
    const rows = await this.coverage.organizationsOf(props.workspaceId);
    const without = rows.filter((row) => !normalizeReferenceCode(row.reference));
    return {
      count: without.length,
      total: rows.length,
      tickets: without.reduce((sum, row) => sum + Number(row.tickets || 0), 0),
    };
  }
}
