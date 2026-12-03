import { DataSource } from 'typeorm';
import { TicketStatus } from '../../../ticket/domain/enums/ticket-status.enum';
import { OrganizationTicketCounts, TicketCounts } from '../../domain/organization-ticket-counts';

/** One grouped query for the whole list: open is any ticket not resolved, discarded ones never count. */
export class SqlOrganizationTicketCounts implements OrganizationTicketCounts {
  constructor(private readonly dataSource: DataSource) {}

  async countsByOrganization(workspaceId: string): Promise<Map<string, TicketCounts>> {
    const rows: { organizationId: string; open: string; total: string }[] = await this.dataSource.query(`
      SELECT "organizationId",
             COUNT(*) FILTER (WHERE status <> $2) AS open,
             COUNT(*) AS total
      FROM tickets
      WHERE "workspaceId" = $1 AND "deletedAt" IS NULL AND "organizationId" IS NOT NULL AND status <> $3
      GROUP BY "organizationId"`, [workspaceId, TicketStatus.RESOLVED, TicketStatus.DISCARDED]);
    return new Map(rows.map((row) => [row.organizationId, { open: Number(row.open), total: Number(row.total) }]));
  }
}
