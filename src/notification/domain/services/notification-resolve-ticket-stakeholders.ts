import { TicketTeamParticipantRepository } from '../../../ticket/domain/repositories/ticket-team-participant.repository';
import { directAgentIds } from '../../../ticket/domain/ticket-assignees';
import { ResolveAssigneePeople } from '../../../ticket/domain/services/ticket-assignee-people-resolve';
import { User } from '../../../user/domain/entities/user';
import { UserRepository } from '../../../user/domain/repositories/user.repository';
import { TicketRepository } from '../../../ticket/domain/repositories/ticket.repository';
import { TicketParticipantRepository } from '../../../ticket/domain/repositories/ticket-participant.repository';

interface ResolveTicketStakeholdersProps {
  ticketId: string;
  excludeUserId: string;
}

export class ResolveTicketStakeholders {
  constructor(
    private readonly ticketRepository: TicketRepository,
    private readonly participantRepository: TicketParticipantRepository,
    private readonly userRepository: UserRepository,
    /** Members of the teams it is assigned to; without it, only the agents assigned directly. */
    private readonly people?: ResolveAssigneePeople,
    /** Teams following or collaborating: their staff are on it too. */
    private readonly teamParticipants?: TicketTeamParticipantRepository,
  ) {}

  async execute(props: ResolveTicketStakeholdersProps): Promise<User[]> {
    const ticket = await this.ticketRepository.findById(props.ticketId);
    if (!ticket) return [];

    const recipientIds = new Set<string>();
    recipientIds.add(ticket.reporterId);
    const assigned = this.people ? await this.people.execute(ticket.assignees, ticket.workspaceId) : directAgentIds(ticket);
    for (const id of assigned) recipientIds.add(id);

    const participants = await this.participantRepository.findByTicketId(props.ticketId);
    for (const p of participants) recipientIds.add(p.userId);
    if (this.people && this.teamParticipants) {
      const teams = await this.teamParticipants.findByTicketId(props.ticketId);
      for (const id of await this.people.execute(teams.map((t) => ({ type: 'team' as const, id: t.teamId })), ticket.workspaceId)) recipientIds.add(id);
    }

    recipientIds.delete(props.excludeUserId);

    if (recipientIds.size === 0) return [];
    return this.userRepository.findByIds([...recipientIds]);
  }
}
