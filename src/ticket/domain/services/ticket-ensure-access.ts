import { TicketTeamParticipantRepository } from '../repositories/ticket-team-participant.repository';
import { isDirectAssignee } from '../ticket-assignees';
import { AccessDeniedError, DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { isRequesterOnly } from '../ticket-requester-side';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS, hasPermission } from '../../../workspace/domain/permissions';
import { WorkspaceRole } from '../../../workspace/domain/enums/workspace-role.enum';
import { TicketRepository } from '../repositories/ticket.repository';
import { TicketParticipantRepository } from '../repositories/ticket-participant.repository';
import { ParticipantRole } from '../enums/participant-role.enum';
import { isQueueStatus } from '../ticket-status-behaviour';

/**
 * `full` manages the ticket (status, assignment, fields). `readonly` cannot, but still takes part
 * in the conversation: see `ensureCanContribute`.
 */
export type TicketAccessLevel = 'full' | 'readonly';

/** The access, and whether the viewer answers for the workspace (an installation admin or any role but contact). */
export interface TicketViewer {
  level: TicketAccessLevel;
  isTeam: boolean;
  /** Of the workspace's staff (or a system admin), whatever their part in this ticket: who works on it is not hidden from them. */
  isStaff: boolean;
  /** An agent who sees it as its requester: they do not make themselves follow it (somebody else can). */
  asRequester?: boolean;
}

/**
 * The one place a participant's role becomes access. Neither edits the ticket: a collaborator reads
 * and writes its internal notes besides, which `isTeam` says.
 */
const PARTICIPANT_ACCESS: Record<ParticipantRole, TicketAccessLevel> = {
  [ParticipantRole.FOLLOWER]: 'readonly',
  [ParticipantRole.COLLABORATOR]: 'readonly',
};

interface Props {
  ticketId: string;
  userId: string;
  workspaceId: string;
  isSystemAdmin: boolean;
}

export class EnsureTicketAccess {
  constructor(
    private readonly ticketRepository: TicketRepository,
    private readonly ensurePermission: EnsureWorkspacePermission,
    private readonly participantRepository: TicketParticipantRepository,
    /** Teams following or collaborating; left out, only people count. */
    private readonly teamParticipants?: TicketTeamParticipantRepository,
  ) {}

  /**
   * Membership is checked before the ticket is loaded, and a ticket missing or outside
   * `workspaceId` is not found for everyone, so neither reveals that a ticket exists.
   */
  async execute(props: Props): Promise<TicketAccessLevel> {
    return (await this.viewer(props)).level;
  }

  /** As execute, also saying whether the viewer is on the team: what the customer side must not read depends on it. */
  async viewer(props: Props): Promise<TicketViewer> {
    const isTeam = (ctx: { role: WorkspaceRole } | null) => !ctx || ctx.role !== WorkspaceRole.USER;
    const ctx = props.isSystemAdmin
      ? null
      : await this.ensurePermission.execute({
          workspaceId: props.workspaceId,
          userId: props.userId,
          anyOf: [PERMISSIONS.TICKET_VIEW, PERMISSIONS.TICKET_VIEW_OWN],
          isSystemAdmin: false,
        });

    const ticket = await this.ticketRepository.findById(props.ticketId);
    if (!ticket || ticket.workspaceId !== props.workspaceId) {
      throw new EntityNotFoundError('Ticket not found');
    }

    if (!ctx || hasPermission(ctx.role, PERMISSIONS.TICKET_VIEW)) return { level: 'full', isTeam: isTeam(ctx), isStaff: isTeam(ctx) };

    const isAgent = ctx.role === WorkspaceRole.AGENT;
    const participants = await this.participantRepository.findByTicketId(props.ticketId);
    // Their own part, or the one a team of theirs has: collaborating beats following
    const direct = participants.find((p) => p.userId === props.userId)?.role ?? null;
    const throughTeams = this.teamParticipants && isAgent ? await this.teamParticipants.roleThroughTeams(props.ticketId, props.userId) : null;
    const role = direct === ParticipantRole.COLLABORATOR || throughTeams === ParticipantRole.COLLABORATOR
      ? ParticipantRole.COLLABORATOR
      : direct ?? throughTeams;

    // An agent who asked for it sees it as anyone who asks: they read and answer it, never its
    // internal notes (following it does not change that: following is not working on it), unless
    // they themselves collaborate on it (a team of theirs doing so is not enough). While it waits in the queue they can take it like any other; once it
    // is theirs they are the team on it.
    if (isAgent && isRequesterOnly(ticket, props.userId)) {
      const level: TicketAccessLevel = isQueueStatus(ticket.status) ? 'full' : 'readonly';
      return { level, isTeam: direct === ParticipantRole.COLLABORATOR, isStaff: true, asRequester: true };
    }

    const hasDirectAccess = isAgent
      // Assigned directly or through a team of theirs: it is their work
      ? (isQueueStatus(ticket.status) || isDirectAssignee(ticket, props.userId) || (await this.ticketRepository.isAssignedTo(ticket.getId(), props.userId)))
      : ticket.reporterId === props.userId;

    if (hasDirectAccess) return { level: 'full', isTeam: isTeam(ctx), isStaff: isTeam(ctx) };

    // Following is not working on it: an agent who only follows it reads it without its internal notes
    if (role) return { level: PARTICIPANT_ACCESS[role], isTeam: isAgent ? role === ParticipantRole.COLLABORATOR : isTeam(ctx), isStaff: isTeam(ctx) };

    throw new AccessDeniedError('You do not have access to this ticket');
  }

  /**
   * Following it oneself: anyone who can see it, except an agent who asked for it and does not have
   * it: they hear of it as its requester already. Somebody else may still add them.
   */
  async ensureCanFollowThemselves(props: Props): Promise<void> {
    if ((await this.viewer(props)).asRequester) {
      throw new DomainValidationError('You asked for this ticket: somebody else can add you as a follower', 'requester-cannot-follow');
    }
  }

  /** Commenting and adding files: open to everyone who can see the ticket, participants included. */
  async ensureCanContribute(props: Props): Promise<TicketAccessLevel> {
    return this.execute(props);
  }

  async ensureFull(props: Props): Promise<void> {
    const level = await this.execute(props);
    if (level === 'readonly') {
      throw new AccessDeniedError('Read-only access to this ticket');
    }
  }
}
