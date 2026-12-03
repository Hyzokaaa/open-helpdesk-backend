import { DataSource } from 'typeorm';
import { NameTranslations } from '../../../shared/domain/localized-name';

/** One slice of a "by status" chart: a workspace status, so each person reads its name in their language. */
export interface TicketsByStatusRow {
  statusId: string;
  /** What the status does (its behaviour). */
  status: string;
  name: string;
  translations: NameTranslations;
  color: string;
  count: number;
}

/**
 * How many tickets each of the workspace's statuses holds, among `tickets t` matching `where`
 * (SQL on alias `t`, with its params): one row per status, not per behaviour.
 */
export async function queryTicketsByStatus(dataSource: DataSource, where: string, params: unknown[]): Promise<TicketsByStatusRow[]> {
  const rows = await dataSource.query(
    `SELECT t."statusId", t.status, s.name, s.translations, s.color, COUNT(*) AS count
     FROM tickets t
     LEFT JOIN ticket_statuses s ON s.id = t."statusId"
     WHERE ${where}
     GROUP BY t."statusId", t.status, s.name, s.translations, s.color
     ORDER BY count DESC`,
    params,
  );
  return rows.map((r: any) => ({
    statusId: r.statusId,
    status: r.status,
    name: r.name ?? r.status,
    translations: r.translations ?? {},
    color: r.color ?? 'gray',
    count: parseInt(r.count, 10),
  }));
}
