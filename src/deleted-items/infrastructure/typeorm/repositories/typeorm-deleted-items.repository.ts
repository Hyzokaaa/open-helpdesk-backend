import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PaginatedResult } from '../../../../shared/domain/paginated-result';
import { DeletedItem } from '../../../domain/entities/deleted-item';
import { DeletedItemKind } from '../../../domain/enums/deleted-item-kind.enum';
import { DeletedItemFilters, DeletedItemsRepository } from '../../../domain/repositories/deleted-items.repository';
import { ticketReferenceOf } from '../../../../ticket/domain/ticket-reference';

/** Where each kind lives and how it is shown and audited: a new kind is one more entry. */
interface KindSql {
  table: string;
  reference: string | null;
  deletedAction: string;
  files: string | null;
  /** Live rows that point at the item without a cascade: cleared before it is erased, or the erase fails */
  detach?: string;
  /** What else coming back changes, besides the deletion mark */
  restoreSet?: string;
  /** What it does not get back with it ($1 is its id) */
  restoreClears?: string;
}

const KINDS: Record<DeletedItemKind, KindSql> = {
  [DeletedItemKind.TICKET]: {
    table: 'tickets',
    // Older tickets have only their number: their reference is worked out as the app does
    reference: 'x.reference',
    deletedAction: 'ticket-deleted',
    // Every attachment records its ticket, also a comment's
    files: `SELECT "s3Key" AS key FROM attachments WHERE "ticketId" = $1`,
    // The time it spent deleted does not count against its SLA, as if it had been paused
    restoreSet: `, "slaPausedSeconds" = "slaPausedSeconds" + CASE WHEN "slaPausedAt" IS NULL AND "resolvedAt" IS NULL
      THEN GREATEST(0, EXTRACT(EPOCH FROM (now() - "deletedAt")))::int ELSE 0 END`,
  },
  [DeletedItemKind.PROJECT]: { table: 'projects', reference: null, deletedAction: 'project-deleted', files: null },
  [DeletedItemKind.DEPARTMENT]: {
    table: 'departments',
    reference: null,
    deletedAction: 'department-deleted',
    files: null,
    // Tickets keep their department after it is deleted, with no cascade on the key: they lose it, as with projects and organizations
    detach: `UPDATE tickets SET "departmentId" = NULL WHERE "departmentId" = $1`,
  },
  // Its agents and its place in departments stay while it is deleted, and come back with it
  // Not what it followed or collaborated on: deleting it took that away (teams deleted before that, too)
  [DeletedItemKind.TEAM]: { table: 'teams', reference: null, deletedAction: 'team-deleted', files: null, restoreClears: `DELETE FROM ticket_team_participants WHERE "teamId" = $1` },
  [DeletedItemKind.ORGANIZATION]: {
    table: 'organizations',
    reference: 'x.reference',
    deletedAction: 'organization-deleted',
    files: `SELECT key FROM organizations, LATERAL (VALUES (logo), (icon)) AS images(key) WHERE id = $1 AND key IS NOT NULL`,
  },
};

interface Row {
  id: string;
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  name: string;
  reference: string | null;
  ticketNumber: number | null;
  deletedAt: Date;
}

@Injectable()
export class TypeOrmDeletedItemsRepository implements DeletedItemsRepository {
  constructor(private readonly dataSource: DataSource) {}

  /** The deleted rows of a kind in a workspace that is not deleted itself */
  private select(kind: DeletedItemKind): string {
    const { table, reference } = KINDS[kind];
    return `SELECT x.id, x."workspaceId", w.name AS "workspaceName", w.slug AS "workspaceSlug", x.name,
              ${reference ?? 'NULL'} AS reference, ${kind === DeletedItemKind.TICKET ? 'x."ticketNumber"' : 'NULL'} AS "ticketNumber", x."deletedAt"
            FROM ${table} x JOIN workspaces w ON w.id = x."workspaceId"
            WHERE x."deletedAt" IS NOT NULL AND w."deletedAt" IS NULL`;
  }

  private toDomain(kind: DeletedItemKind, { ticketNumber, ...row }: Row): DeletedItem {
    const reference = kind === DeletedItemKind.TICKET ? ticketReferenceOf({ reference: row.reference, ticketNumber: ticketNumber ?? 0 }) : row.reference;
    return new DeletedItem({ kind, ...row, reference, deletedAt: new Date(row.deletedAt) });
  }

  async findPage(kind: DeletedItemKind, filters: DeletedItemFilters, page: number, limit: number): Promise<PaginatedResult<DeletedItem>> {
    const params: unknown[] = [];
    let where = '';
    if (filters.workspaceId) {
      params.push(filters.workspaceId);
      where += ` AND x."workspaceId" = $${params.length}`;
    }
    if (filters.search?.trim()) {
      params.push(`%${filters.search.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
      const reference = KINDS[kind].reference;
      where += ` AND (x.name ILIKE $${params.length}${reference ? ` OR ${reference} ILIKE $${params.length}` : ''})`;
    }
    const base = this.select(kind) + where;
    const [{ total }] = await this.dataSource.query(`SELECT COUNT(*)::int AS total FROM (${base}) t`, params);
    const rows: Row[] = await this.dataSource.query(
      `${base} ORDER BY x."deletedAt" DESC, x.id LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, (page - 1) * limit],
    );
    return { items: rows.map((r) => this.toDomain(kind, r)), total, page, limit };
  }

  async findById(kind: DeletedItemKind, id: string): Promise<DeletedItem | null> {
    const [row]: Row[] = await this.dataSource.query(`${this.select(kind)} AND x.id = $1`, [id]);
    return row ? this.toDomain(kind, row) : null;
  }

  async restore(kind: DeletedItemKind, id: string, name?: string): Promise<void> {
    const { table, restoreSet, restoreClears } = KINDS[kind];
    if (restoreClears) await this.dataSource.query(restoreClears, [id]);
    const rename = name === undefined ? '' : ', name = $2';
    await this.dataSource.query(
      `UPDATE ${table} SET "deletedAt" = NULL${restoreSet ?? ''}${rename} WHERE id = $1 AND "deletedAt" IS NOT NULL`,
      name === undefined ? [id] : [id, name],
    );
  }

  async liveNames(kind: DeletedItemKind, workspaceId: string): Promise<string[]> {
    const rows: { name: string }[] = await this.dataSource.query(
      `SELECT name FROM ${KINDS[kind].table} WHERE "workspaceId" = $1 AND "deletedAt" IS NULL`,
      [workspaceId],
    );
    return rows.map((r) => r.name);
  }

  async findDeletedBefore(kind: DeletedItemKind, before: Date, limit: number): Promise<string[]> {
    const rows: { id: string }[] = await this.dataSource.query(
      `SELECT id FROM ${KINDS[kind].table} WHERE "deletedAt" IS NOT NULL AND "deletedAt" < $1 ORDER BY "deletedAt" LIMIT $2`,
      [before, limit],
    );
    return rows.map((r) => r.id);
  }

  async fileKeysOf(kind: DeletedItemKind, id: string): Promise<string[]> {
    const sql = KINDS[kind].files;
    if (!sql) return [];
    const rows: { key: string | null }[] = await this.dataSource.query(sql, [id]);
    return rows.map((r) => r.key).filter((k): k is string => !!k);
  }

  async purge(kind: DeletedItemKind, id: string, deletedBefore: Date): Promise<boolean> {
    const { table, detach } = KINDS[kind];
    return this.dataSource.transaction(async (manager) => {
      // Only a row still deleted, and long enough: one restored meanwhile is never erased from here
      const [row] = await manager.query(`SELECT id FROM ${table} WHERE id = $1 AND "deletedAt" IS NOT NULL AND "deletedAt" < $2 FOR UPDATE`, [id, deletedBefore]);
      if (!row) return false;
      if (detach) await manager.query(detach, [id]);
      await manager.query(`DELETE FROM ${table} WHERE id = $1`, [id]);
      return true;
    });
  }

  async deletedBy(kind: DeletedItemKind, ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    // The latest deletion of each: one deleted, restored and deleted again names who did it last
    const rows: { entityId: string; userId: string }[] = await this.dataSource.query(
      `SELECT DISTINCT ON ("entityId") "entityId", "userId" FROM audit_log_entries
       WHERE action = $1 AND "entityId" = ANY($2) AND "userId" IS NOT NULL
       ORDER BY "entityId", "createdAt" DESC`,
      [KINDS[kind].deletedAction, ids],
    );
    return new Map(rows.map((r) => [r.entityId, r.userId]));
  }
}
