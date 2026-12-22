import { AccessDeniedError } from '../../../shared/domain/errors';
import { WorkspaceMemberRepository } from '../../../workspace/domain/repositories/workspace-member.repository';
import { WorkspaceRole } from '../../../workspace/domain/enums/workspace-role.enum';
import { TicketRepository } from '../repositories/ticket.repository';

interface Props {
  ticketId: string;
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
}

/**
 * Who brings collaborators onto a ticket, or takes them off by hand: admins, supervisors and whoever
 * has it (assigned by name or through a team). A collaborator reads the internal notes, so this is
 * not every agent's call. Mentioning someone in a note is the other way in.
 */
export class EnsureCanManageCollaborators {
  constructor(
    private readonly tickets: TicketRepository,
    private readonly members: WorkspaceMemberRepository,
  ) {}

  async execute(props: Props): Promise<void> {
    if (props.isSystemAdmin) return;
    const member = await this.members.findByWorkspaceAndUser(props.workspaceId, props.userId);
    if (member && (member.role === WorkspaceRole.ADMIN || member.role === WorkspaceRole.SUPERVISOR)) return;
    if (member && member.role === WorkspaceRole.AGENT && (await this.tickets.isAssignedTo(props.ticketId, props.userId))) return;
    throw new AccessDeniedError('Only admins, supervisors and whoever has the ticket can choose its collaborators');
  }
}
