import { DataSource } from 'typeorm';
import { OrganizationReferenceCoverage, OrganizationReferenceRow } from '../../domain/organization-reference-coverage';

/** The workspace's organizations with their code and how many of its tickets (not deleted) each has. */
export class SqlOrganizationReferenceCoverage implements OrganizationReferenceCoverage {
  constructor(private readonly dataSource: DataSource) {}

  async organizationsOf(workspaceId: string): Promise<OrganizationReferenceRow[]> {
    const rows: { reference: string | null; tickets: string | number }[] = await this.dataSource.query(`
      SELECT o.reference, COUNT(t.id) AS tickets
      FROM organizations o
      LEFT JOIN tickets t ON t."organizationId" = o.id AND t."workspaceId" = $1 AND t."deletedAt" IS NULL
      WHERE o."workspaceId" = $1 AND o."deletedAt" IS NULL
      GROUP BY o.id, o.reference`, [workspaceId]);
    return rows.map((row) => ({ reference: row.reference, tickets: Number(row.tickets) }));
  }
}
