import { PortalClosedError, WorkspaceSuspendedError } from '../../../shared/domain/errors';
import { User } from '../../../user/domain/entities/user';
import { UserRepository } from '../../../user/domain/repositories/user.repository';
import { Workspace } from '../../../workspace/domain/entities/workspace';
import { WorkspaceRepository } from '../../../workspace/domain/repositories/workspace.repository';
import { Ticket } from '../entities/ticket';
import { TicketRepository } from '../repositories/ticket.repository';
import { TicketPortalAccessRepository } from '../repositories/ticket-portal-access.repository';

export interface ResolvedPortalAccess {
  ticket: Ticket;
  workspace: Workspace;
  /** Who the link belongs to: they read the ticket and comment on it in the portal. */
  user: User;
}

/**
 * Who opens a ticket through a portal link, or null when the link no longer opens anything:
 * unknown token, ticket or workspace deleted, or its owner deactivated (a deactivated person
 * loses the portal as they lose the dashboard). While the workspace's portal is closed a live link
 * does not open either (PortalClosedError, so the page sends its owner to sign in); it works again
 * once the portal is reopened. A suspended workspace's links do not open either
 * (WorkspaceSuspendedError), until it is reactivated.
 */
export class ResolveTicketPortalAccess {
  constructor(
    private readonly accessRepository: TicketPortalAccessRepository,
    private readonly ticketRepository: TicketRepository,
    private readonly workspaceRepository: WorkspaceRepository,
    private readonly userRepository: UserRepository,
  ) {}

  async execute(token: string): Promise<ResolvedPortalAccess | null> {
    const access = await this.accessRepository.findByToken(token);
    if (!access) return null;

    const ticket = await this.ticketRepository.findById(access.ticketId);
    if (!ticket) return null;

    const [workspace, user] = await Promise.all([
      this.workspaceRepository.findById(ticket.workspaceId),
      this.userRepository.findById(access.userId),
    ]);
    // Suspended: the link is still good, the workspace is not available for now
    if (!workspace && (await this.workspaceRepository.findByIdIncludingSuspended(ticket.workspaceId))?.isSuspended()) {
      throw new WorkspaceSuspendedError();
    }
    if (!workspace || !user || !user.isActive) return null;
    if (!workspace.portalEnabled) throw new PortalClosedError('This portal requires signing in');

    return { ticket, workspace, user };
  }
}
