import { DomainValidationError } from '../../../shared/domain/errors';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../workspace/domain/permissions';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { TeamRepository } from '../../../team/domain/repositories/team.repository';
import { EnsureTicketAccess } from '../../domain/services/ticket-ensure-access';
import { EnsureCanManageCollaborators } from '../../domain/services/ticket-ensure-can-manage-collaborators';
import { TicketTeamParticipate } from '../../domain/services/ticket-team-participate';
import { TicketTeamParticipantRepository } from '../../domain/repositories/ticket-team-participant.repository';
import { ParticipantRole } from '../../domain/enums/participant-role.enum';

interface Props {
  ticketId: string;
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
  teamId: string;
}

/**
 * Brings a team onto a ticket by hand, or takes it off. Following needs `ticket.participants.manage`,
 * as for a person; collaborating (internal notes) is for admins, supervisors and whoever has it.
 */
export class TicketTeamParticipantsCommand {
  constructor(
    private readonly ensureTicketAccess: EnsureTicketAccess,
    private readonly ensurePermission: EnsureWorkspacePermission,
    private readonly canManageCollaborators: EnsureCanManageCollaborators,
    private readonly participate: TicketTeamParticipate,
    private readonly participants: TicketTeamParticipantRepository,
    private readonly teams: TeamRepository,
    private readonly createAuditLog: CreateAuditLogEntry,
  ) {}

  async add(props: Props & { role: ParticipantRole }): Promise<{ added: boolean }> {
    await this.allowed(props, props.role);
    const added = await this.participate.execute({ ...props, actorId: props.userId, reason: 'manual', source: 'ui' });
    return { added };
  }

  async remove(props: Props): Promise<{ removed: boolean }> {
    const current = (await this.participants.findByTicketId(props.ticketId)).find((p) => p.teamId === props.teamId);
    if (!current) return { removed: false };
    await this.allowed(props, current.role);
    await this.participants.remove(props.ticketId, props.teamId);
    const team = await this.teams.findById(props.teamId);
    await this.createAuditLog.execute({
      action: AuditAction.PARTICIPANT_REMOVED,
      category: AuditCategory.TICKET,
      level: AuditLevel.INFO,
      source: 'ui',
      entityType: 'ticket',
      entityId: props.ticketId,
      userId: props.userId,
      workspaceId: props.workspaceId,
      metadata: { participantTeamId: props.teamId, target: team ? `${team.name} (team)` : undefined, role: current.role },
    });
    return { removed: true };
  }

  private async allowed(props: Props, role: ParticipantRole): Promise<void> {
    const access = { ticketId: props.ticketId, workspaceId: props.workspaceId, userId: props.userId, isSystemAdmin: props.isSystemAdmin };
    await this.ensureTicketAccess.ensureFull(access);
    await this.ensurePermission.execute({ workspaceId: props.workspaceId, userId: props.userId, permission: PERMISSIONS.TICKET_PARTICIPANTS_MANAGE, isSystemAdmin: props.isSystemAdmin });
    if (role === ParticipantRole.COLLABORATOR) await this.canManageCollaborators.execute(access);
    else if (role !== ParticipantRole.FOLLOWER) throw new DomainValidationError('Unknown role');
  }
}
