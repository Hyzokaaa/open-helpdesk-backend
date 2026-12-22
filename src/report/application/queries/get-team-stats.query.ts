import { DataSource } from 'typeorm';
import { TicketsByStatusRow, queryTicketsByStatus } from './tickets-by-status';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS, hasPermission } from '../../../workspace/domain/permissions';
import { TeamRepository } from '../../../team/domain/repositories/team.repository';
import { TeamMemberRepository } from '../../../team/domain/repositories/team-member.repository';
import { AccessDeniedError, EntityNotFoundError } from '../../../shared/domain/errors';

interface Props {
  workspaceId: string;
  requesterId: string;
  teamId: string;
  isSystemAdmin: boolean;
  dateFrom: Date | null;
  dateTo: Date | null;
}

export interface TeamStatsResult {
  team: { id: string; name: string; description: string | null };
  overview: {
    resolvedTotal: number;
    resolvedPeriod: number;
    totalAssigned: number;
    activeTickets: number;
    avgResolutionTimeHours: number | null;
    avgFirstResponseTimeHours: number | null;
    csatScore: number | null;
    csatResponseCount: number;
  };
  ticketsByStatus: TicketsByStatusRow[];
  resolutionTrend: { date: string; resolved: number }[];
}

/** The tickets of `t` assigned to the team ($2) now: what its statistics count. */
const OF_TEAM = `EXISTS (SELECT 1 FROM ticket_assignees ta WHERE ta."ticketId" = t.id AND ta."teamId" = $2)`;
/** Tickets that count in reports: not deleted nor left out of them. */
const COUNTED = `t."workspaceId" = $1 AND t."deletedAt" IS NULL AND NOT t."excludedFromMetrics"`;
/** Resolved, not discarded. */
const RESOLVED = `t."resolvedAt" IS NOT NULL AND t."discardReason" IS NULL`;

/**
 * A team's statistics, as an agent's: the tickets assigned to the team (a ticket of two teams
 * counts for both), its first response by whoever has it and its customers' satisfaction. Counted
 * by who has each ticket now, also once resolved. For whoever sees reports, and for its own agents.
 */
export class GetTeamStatsQuery {
  constructor(
    private readonly dataSource: DataSource,
    private readonly ensurePermission: EnsureWorkspacePermission,
    private readonly teams: TeamRepository,
    private readonly teamMembers: TeamMemberRepository,
  ) {}

  async execute(props: Props): Promise<TeamStatsResult> {
    const member = await this.ensurePermission.execute({ workspaceId: props.workspaceId, userId: props.requesterId, isSystemAdmin: props.isSystemAdmin });
    const team = await this.teams.findById(props.teamId);
    if (!team || team.workspaceId !== props.workspaceId) throw new EntityNotFoundError('Team not found');
    const seesReports = props.isSystemAdmin || hasPermission(member.role, PERMISSIONS.REPORT_VIEW);
    if (!seesReports) {
      const ownTeam = (await this.teamMembers.findByTeamId(props.teamId)).some((m) => m.userId === props.requesterId);
      if (!ownTeam) throw new AccessDeniedError('You cannot see this team\'s statistics');
    }

    const [overview, ticketsByStatus, resolutionTrend] = await Promise.all([
      this.overview(props),
      queryTicketsByStatus(this.dataSource, `${COUNTED} AND ${OF_TEAM}`, [props.workspaceId, props.teamId]),
      this.resolutionTrend(props),
    ]);
    return { team: { id: team.getId(), name: team.name, description: team.description }, overview, ticketsByStatus, resolutionTrend };
  }

  private period(col: string, props: Props): { sql: string; params: unknown[] } {
    if (!props.dateFrom || !props.dateTo) return { sql: '', params: [] };
    return { sql: ` AND ${col} >= $3 AND ${col} < $4`, params: [props.dateFrom, props.dateTo] };
  }

  private async count(where: string, params: unknown[]): Promise<number> {
    const [row] = await this.dataSource.query(`SELECT COUNT(*) AS count FROM tickets t WHERE ${where}`, params);
    return parseInt(row.count, 10);
  }

  private async overview(props: Props): Promise<TeamStatsResult['overview']> {
    const base = [props.workspaceId, props.teamId];
    const resolvedIn = this.period('t."resolvedAt"', props);
    const createdIn = this.period('t."createdAt"', props);
    const respondedIn = this.period('cr."respondedAt"', props);

    const [resolvedTotal, resolvedPeriod, totalAssigned, activeTickets, [resolution], [firstResponse], [csat]] = await Promise.all([
      this.count(`${COUNTED} AND ${OF_TEAM} AND ${RESOLVED}`, base),
      this.count(`${COUNTED} AND ${OF_TEAM} AND ${RESOLVED}${resolvedIn.sql}`, [...base, ...resolvedIn.params]),
      this.count(`${COUNTED} AND ${OF_TEAM}`, base),
      this.count(`${COUNTED} AND ${OF_TEAM} AND t.status NOT IN ('resolved', 'discarded')`, base),
      this.dataSource.query(
        `SELECT AVG(EXTRACT(EPOCH FROM (t."resolvedAt" - t."createdAt")) / 3600) AS avg_hours FROM tickets t
         WHERE ${COUNTED} AND ${OF_TEAM} AND ${RESOLVED}${resolvedIn.sql}`,
        [...base, ...resolvedIn.params],
      ),
      // The first response by whoever has the ticket, as the ticket records it
      this.dataSource.query(
        `SELECT AVG(EXTRACT(EPOCH FROM (t."firstResponseAt" - t."createdAt")) / 3600) AS avg_hours FROM tickets t
         WHERE ${COUNTED} AND ${OF_TEAM} AND t."firstResponseAt" IS NOT NULL${createdIn.sql}`,
        [...base, ...createdIn.params],
      ),
      this.dataSource.query(
        `SELECT AVG(CASE cr.rating WHEN 'good' THEN 100 WHEN 'neutral' THEN 50 WHEN 'bad' THEN 0 END) AS score, COUNT(*) AS total
         FROM csat_responses cr INNER JOIN tickets t ON t.id = cr."ticketId"
         WHERE cr."workspaceId" = $1 AND ${OF_TEAM} AND cr.rating IS NOT NULL AND t."deletedAt" IS NULL AND NOT t."excludedFromMetrics"${respondedIn.sql}`,
        [...base, ...respondedIn.params],
      ),
    ]);

    return {
      resolvedTotal,
      resolvedPeriod,
      totalAssigned,
      activeTickets,
      avgResolutionTimeHours: resolution.avg_hours ? parseFloat(resolution.avg_hours) : null,
      avgFirstResponseTimeHours: firstResponse.avg_hours ? parseFloat(firstResponse.avg_hours) : null,
      csatScore: csat.score ? parseFloat(csat.score) : null,
      csatResponseCount: parseInt(csat.total, 10),
    };
  }

  private async resolutionTrend(props: Props): Promise<{ date: string; resolved: number }[]> {
    const resolvedIn = this.period('t."resolvedAt"', props);
    const rows = await this.dataSource.query(
      `SELECT DATE(t."resolvedAt") AS date, COUNT(*) AS count FROM tickets t
       WHERE ${COUNTED} AND ${OF_TEAM} AND ${RESOLVED}${resolvedIn.sql}
       GROUP BY DATE(t."resolvedAt") ORDER BY date`,
      [props.workspaceId, props.teamId, ...resolvedIn.params],
    );
    return rows.map((r: { date: Date | string; count: string }) => ({
      date: r.date instanceof Date ? r.date.toISOString().split('T')[0] : String(r.date),
      resolved: parseInt(r.count, 10),
    }));
  }
}
