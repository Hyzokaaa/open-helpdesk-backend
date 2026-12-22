import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TicketTeamParticipant } from '../../../domain/entities/ticket-team-participant';
import { ParticipantRole } from '../../../domain/enums/participant-role.enum';
import { TicketTeamParticipantRepository } from '../../../domain/repositories/ticket-team-participant.repository';
import { TicketTeamParticipantModel } from '../models/ticket-team-participant.model';

@Injectable()
export class TypeOrmTicketTeamParticipantRepository implements TicketTeamParticipantRepository {
  constructor(
    @InjectRepository(TicketTeamParticipantModel)
    private readonly repository: Repository<TicketTeamParticipantModel>,
  ) {}

  async removeAllOfTeam(teamId: string): Promise<void> {
    await this.repository.delete({ teamId });
  }

  async save(participant: TicketTeamParticipant): Promise<void> {
    await this.repository.query(
      `INSERT INTO ticket_team_participants (id, "ticketId", "teamId", role) VALUES ($1, $2, $3, $4)
       ON CONFLICT ("ticketId", "teamId") DO UPDATE SET role = EXCLUDED.role`,
      [participant.getId(), participant.ticketId, participant.teamId, participant.role],
    );
  }

  async remove(ticketId: string, teamId: string): Promise<void> {
    await this.repository.delete({ ticketId, teamId });
  }

  async findByTicketId(ticketId: string): Promise<TicketTeamParticipant[]> {
    const models = await this.repository
      .createQueryBuilder('p')
      .innerJoin('p.team', 'team')
      .where('p.ticketId = :ticketId', { ticketId })
      .andWhere('team.deletedAt IS NULL')
      .orderBy('p.createdAt', 'ASC')
      .getMany();
    return models.map((m) => new TicketTeamParticipant({ id: m.id, ticketId: m.ticketId, teamId: m.teamId, role: m.role as ParticipantRole }));
  }

  async roleThroughTeams(ticketId: string, userId: string): Promise<ParticipantRole | null> {
    const rows: { role: string }[] = await this.repository.query(
      `SELECT p.role FROM ticket_team_participants p
         JOIN teams t ON t.id = p."teamId" AND t."deletedAt" IS NULL
         JOIN team_members tm ON tm."teamId" = t.id AND tm."userId" = $2
         JOIN workspace_members wm ON wm."userId" = tm."userId" AND wm."workspaceId" = t."workspaceId" AND wm.role IN ('admin', 'supervisor', 'agent')
        WHERE p."ticketId" = $1`,
      [ticketId, userId],
    );
    if (rows.some((r) => r.role === ParticipantRole.COLLABORATOR)) return ParticipantRole.COLLABORATOR;
    return rows.length ? ParticipantRole.FOLLOWER : null;
  }
}
