import { DataSource, EntityManager } from 'typeorm';
import { TicketReferenceFormat, formatTicketReference, ticketReferenceFormatOf } from '../../../ticket/domain/ticket-reference';
import { WorkspaceTicketReference } from '../../domain/entities/workspace-ticket-reference';
import { TicketReferenceRewriter } from '../../domain/ticket-reference-rewriter';

const BATCH = 5000;

/** Every ticket of a workspace, with the reference its organization has now (none once it is deleted). */
const TICKETS_SQL = `
  SELECT t.id, t."ticketNumber", t.reference, o.reference AS "organizationReference"
  FROM tickets t
  LEFT JOIN organizations o ON o.id = t."organizationId" AND o."deletedAt" IS NULL
  WHERE t."workspaceId" = $1`;

/**
 * Rewrites the references in one transaction, under the lock ticket creation takes, so no ticket
 * is created meanwhile. They are cleared first: numbers are unique, so the new references are too,
 * but an old one could equal a new one mid-way and trip the unique index. When the format includes
 * the organization, each ticket takes the reference its organization has now, as a ticket created
 * today would.
 */
export class SqlTicketReferenceRewriter implements TicketReferenceRewriter {
  constructor(private readonly dataSource: DataSource) {}

  async rewriteAll(workspaceId: string, format: TicketReferenceFormat): Promise<number> {
    return this.dataSource.transaction(async (manager) => {
      await manager.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [workspaceId]);
      return this.rewriteWith(manager, workspaceId, format);
    });
  }

  async saveFormatAndRewriteAll(settings: WorkspaceTicketReference): Promise<number> {
    return this.dataSource.transaction(async (manager) => {
      await manager.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [settings.workspaceId]);
      // New tickets wait on the same lock, so none is created between the format and the rewrite
      await manager.query(`
        INSERT INTO workspace_ticket_references ("workspaceId", style, prefix, secret, "includeOrganization")
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT ("workspaceId") DO UPDATE SET style = EXCLUDED.style, prefix = EXCLUDED.prefix,
          secret = EXCLUDED.secret, "includeOrganization" = EXCLUDED."includeOrganization", "updatedAt" = now()`,
      [settings.workspaceId, settings.style, settings.prefix, settings.secret, settings.includeOrganization]);
      return this.rewriteWith(manager, settings.workspaceId, ticketReferenceFormatOf(settings));
    });
  }

  private async rewriteWith(manager: EntityManager, workspaceId: string, format: TicketReferenceFormat): Promise<number> {
    await manager.query(`UPDATE tickets SET reference = NULL WHERE "workspaceId" = $1`, [workspaceId]);
    const rows: { id: string; ticketNumber: number; organizationReference: string | null }[] = await manager.query(
      TICKETS_SQL, [workspaceId],
    );
    for (let i = 0; i < rows.length; i += BATCH) {
      const batch = rows.slice(i, i + BATCH);
      await manager.query(
        `UPDATE tickets AS t SET reference = v.reference
         FROM (SELECT unnest($1::varchar[]) AS id, unnest($2::varchar[]) AS reference) AS v
         WHERE t.id = v.id`,
        [batch.map((r) => r.id), batch.map((r) => formatTicketReference(Number(r.ticketNumber), format, r.organizationReference))],
      );
    }
    return rows.length;
  }

  // The random format needs the workspace secret, so the comparison is made here and not in SQL
  async countDiffering(workspaceId: string, format: TicketReferenceFormat): Promise<number> {
    const rows: { ticketNumber: number; reference: string | null; organizationReference: string | null }[] = await this.dataSource.query(
      TICKETS_SQL, [workspaceId],
    );
    return rows.filter((r) => r.reference !== formatTicketReference(Number(r.ticketNumber), format, r.organizationReference)).length;
  }
}
