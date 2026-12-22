import { IdGenerator } from '../../../shared/domain/id-generator';
import { DomainValidationError } from '../../../shared/domain/errors';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { TeamRepository } from '../../../team/domain/repositories/team.repository';
import { TicketTeamParticipant } from '../entities/ticket-team-participant';
import { ParticipantRole } from '../enums/participant-role.enum';
import { TicketTeamParticipantRepository } from '../repositories/ticket-team-participant.repository';

interface Props {
  ticketId: string;
  workspaceId: string;
  teamId: string;
  role: ParticipantRole;
  /** Who did it, and why, for the ticket's story. */
  actorId: string;
  reason: 'mention' | 'note-mention' | 'manual';
  source: string;
}

/**
 * Makes a team follow or collaborate on a ticket. A team already collaborating never goes back to
 * following; doing it twice does nothing. Returns whether anything changed.
 */
export class TicketTeamParticipate {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly participants: TicketTeamParticipantRepository,
    private readonly teams: TeamRepository,
    private readonly createAuditLog: CreateAuditLogEntry,
  ) {}

  async execute(props: Props): Promise<boolean> {
    const team = await this.teams.findById(props.teamId);
    if (!team || team.workspaceId !== props.workspaceId) throw new DomainValidationError('Team must be of this workspace');
    const current = (await this.participants.findByTicketId(props.ticketId)).find((p) => p.teamId === props.teamId);
    if (current && (current.role === props.role || current.role === ParticipantRole.COLLABORATOR)) return false;
    await this.participants.save(new TicketTeamParticipant({ id: current?.getId() ?? this.idGenerator.create(), ticketId: props.ticketId, teamId: props.teamId, role: props.role }));
    await this.createAuditLog.execute({
      action: AuditAction.PARTICIPANT_ADDED,
      category: AuditCategory.TICKET,
      level: AuditLevel.INFO,
      source: props.source,
      entityType: 'ticket',
      entityId: props.ticketId,
      userId: props.actorId,
      workspaceId: props.workspaceId,
      metadata: { participantTeamId: props.teamId, target: `${team.name} (team)`, role: props.role, reason: props.reason },
    });
    return true;
  }
}
