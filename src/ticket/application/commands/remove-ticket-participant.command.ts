import { ParticipantRole } from '../../domain/enums/participant-role.enum';
import { EnsureCanManageCollaborators } from '../../domain/services/ticket-ensure-can-manage-collaborators';
import { Command } from '../../../shared/domain/command';
import { RevokeTicketPortalAccess } from '../../domain/services/ticket-portal-access-revoke';
import { TicketParticipantRepository } from '../../domain/repositories/ticket-participant.repository';
import { EnsureTicketAccess } from '../../domain/services/ticket-ensure-access';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../workspace/domain/permissions';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { UserRepository } from '../../../user/domain/repositories/user.repository';

interface Props {
  ticketId: string;
  workspaceId: string;
  /** Who is acting. */
  userId: string;
  /** Who is removed. */
  targetUserId: string;
  isSystemAdmin: boolean;
}

export interface RemoveTicketParticipantResponse {
  removed: true;
}

/** Anyone may unfollow a ticket they can see; removing someone else needs `ticket.participants.manage`. */
export class RemoveTicketParticipantCommand implements Command<Props, RemoveTicketParticipantResponse> {
  constructor(
    private readonly participantRepository: TicketParticipantRepository,
    private readonly ensureTicketAccess: EnsureTicketAccess,
    private readonly ensurePermission: EnsureWorkspacePermission,
    private readonly createAuditLog: CreateAuditLogEntry,
    private readonly revokePortalAccess: RevokeTicketPortalAccess,
    private readonly userRepository?: UserRepository,
    /** Who may take a collaborator off; left out, anyone who manages participants. */
    private readonly canManageCollaborators?: EnsureCanManageCollaborators,
  ) {}

  async execute(props: Props): Promise<RemoveTicketParticipantResponse> {
    const access = { ticketId: props.ticketId, workspaceId: props.workspaceId, userId: props.userId, isSystemAdmin: props.isSystemAdmin };

    if (props.targetUserId === props.userId) {
      await this.ensureTicketAccess.execute(access);
    } else {
      await this.ensureTicketAccess.ensureFull(access);
      await this.ensurePermission.execute({
        workspaceId: props.workspaceId,
        userId: props.userId,
        permission: PERMISSIONS.TICKET_PARTICIPANTS_MANAGE,
        isSystemAdmin: props.isSystemAdmin,
      });
    }

    // Taking someone else off as collaborator is the same call as making them one
    if (props.targetUserId !== props.userId && this.canManageCollaborators) {
      const current = (await this.participantRepository.findByTicketId(props.ticketId)).find((p) => p.userId === props.targetUserId);
      if (current?.role === ParticipantRole.COLLABORATOR) await this.canManageCollaborators.execute(access);
    }

    await this.participantRepository.remove(props.ticketId, props.targetUserId);
    // No longer on the ticket: their portal link stops opening it
    await this.revokePortalAccess.execute({ ticketId: props.ticketId, userId: props.targetUserId });

    await this.createAuditLog.execute({
      action: AuditAction.PARTICIPANT_REMOVED,
      category: AuditCategory.TICKET,
      level: AuditLevel.INFO,
      source: 'ui',
      entityType: 'ticket',
      entityId: props.ticketId,
      userId: props.userId,
      workspaceId: props.workspaceId,
      metadata: { participantUserId: props.targetUserId, target: await this.targetLabel(props.targetUserId) },
    });

    return { removed: true };
  }

  /** Who was added or removed, by name and email, so the audit entry reads without a lookup. */
  private async targetLabel(userId: string): Promise<string | undefined> {
    const user = this.userRepository ? await this.userRepository.findById(userId) : null;
    return user ? `${user.firstName} ${user.lastName} (${user.email})` : undefined;
  }
}
