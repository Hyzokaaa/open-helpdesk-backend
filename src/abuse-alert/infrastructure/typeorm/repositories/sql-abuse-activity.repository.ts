import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { WorkspaceActivity } from '../../../domain/entities/workspace-activity';
import { AbuseSignal } from '../../../domain/enums/abuse-signal.enum';
import { AbuseActivityRepository } from '../../../domain/repositories/abuse-activity.repository';

/** Tickets a workspace opens itself: from email they are the customers' doing, not the workspace's. */
const OWN_TICKET_SOURCES = ['ui', 'api', 'portal'];

/** The emails that can reach customers, as the email log names them; their team recipients are taken out below. */
export const CUSTOMER_EMAIL_TYPES = ['confirmation', 'comment-notification', 'status-change', 'ticket-reopened', 'csat-survey'];

/** The team: their copies of the same emails are not emails to customers. */
const TEAM_ROLES = ['admin', 'supervisor', 'agent'];

/**
 * Reads the activity straight from the tickets and the email log: one audit entry per email, sent
 * or failed in the sending (a send the provider refused for volume still counts), never one left
 * out on purpose (muted, opted out, no mail server). Recipients are counted one by one, team
 * members aside.
 */
@Injectable()
export class SqlAbuseActivityRepository implements AbuseActivityRepository {
  constructor(private readonly dataSource: DataSource) {}

  async activitySince(since: Date): Promise<WorkspaceActivity[]> {
    const rows: { id: string; name: string; slug: string; createdAt: Date; tickets: number; customerEmails: number }[] = await this.dataSource.query(
      `WITH t AS (
         SELECT "workspaceId", COUNT(*)::int AS n FROM tickets
         WHERE "createdAt" >= $1 AND source = ANY($2) GROUP BY "workspaceId"
       ), r AS (
         SELECT a."workspaceId", lower(btrim(to_addr.value)) AS address
         FROM audit_log_entries a
         CROSS JOIN LATERAL jsonb_array_elements_text(COALESCE(a.metadata->'to', '[]'::jsonb)) AS to_addr(value)
         WHERE a.category = 'email' AND a."createdAt" >= $1 AND a."workspaceId" IS NOT NULL AND a.metadata->>'type' = ANY($3)
           AND (a.action = 'email-sent' OR (a.action = 'email-send-failed' AND a.metadata->>'reason' = 'send-failed'))
       ), e AS (
         SELECT r."workspaceId", COUNT(*)::int AS n FROM r
         WHERE NOT EXISTS (
           SELECT 1 FROM workspace_members m JOIN users u ON u.id = m."userId"
           WHERE m."workspaceId" = r."workspaceId" AND m.role = ANY($4) AND lower(u.email) = r.address
         )
         GROUP BY r."workspaceId"
       )
       SELECT w.id, w.name, w.slug, w."createdAt", COALESCE(t.n, 0) AS tickets, COALESCE(e.n, 0) AS "customerEmails"
       FROM workspaces w
       LEFT JOIN t ON t."workspaceId" = w.id
       LEFT JOIN e ON e."workspaceId" = w.id
       -- A workspace deleted within the window still counts: deleting it must not hide what it did
       WHERE (t.n IS NOT NULL OR e.n IS NOT NULL) AND w."suspendedAt" IS NULL
         AND (w."deletedAt" IS NULL OR w."deletedAt" >= $1)`,
      [since, OWN_TICKET_SOURCES, CUSTOMER_EMAIL_TYPES, TEAM_ROLES],
    );
    return rows.map((r) => new WorkspaceActivity({
      workspaceId: r.id,
      workspaceName: r.name,
      workspaceSlug: r.slug,
      workspaceCreatedAt: new Date(r.createdAt),
      tickets: r.tickets,
      customerEmails: r.customerEmails,
    }));
  }

  async lastAlertAt(workspaceId: string, signal: AbuseSignal): Promise<Date | null> {
    const [row]: { at: Date | null }[] = await this.dataSource.query(
      `SELECT MAX("createdAt") AS at FROM audit_log_entries
       WHERE action = 'abuse-alert-raised' AND "entityType" = 'workspace' AND "entityId" = $1 AND metadata->>'signal' = $2`,
      [workspaceId, signal],
    );
    return row?.at ? new Date(row.at) : null;
  }
}
