import { TicketParticipant } from '../../src/ticket/domain/entities/ticket-participant';
import { ParticipantRole } from '../../src/ticket/domain/enums/participant-role.enum';
import { TicketParticipantRepository } from '../../src/ticket/domain/repositories/ticket-participant.repository';
import { TicketTeamParticipant } from '../../src/ticket/domain/entities/ticket-team-participant';
import { TicketTeamParticipantRepository } from '../../src/ticket/domain/repositories/ticket-team-participant.repository';

export class MockTicketParticipantRepository implements TicketParticipantRepository {
  private participants: TicketParticipant[] = [];

  async add(participant: TicketParticipant): Promise<void> {
    this.participants.push(participant);
  }

  async remove(ticketId: string, userId: string): Promise<void> {
    this.participants = this.participants.filter(
      (p) => !(p.ticketId === ticketId && p.userId === userId),
    );
  }

  async findByTicketId(ticketId: string): Promise<TicketParticipant[]> {
    return this.participants.filter((p) => p.ticketId === ticketId);
  }

  async findByUserId(userId: string, role?: ParticipantRole): Promise<TicketParticipant[]> {
    return this.participants.filter(
      (p) => p.userId === userId && (!role || p.role === role),
    );
  }

  async setRole(ticketId: string, userId: string, role: ParticipantRole): Promise<void> {
    for (const p of this.participants) if (p.ticketId === ticketId && p.userId === userId) p.role = role;
  }

  async exists(ticketId: string, userId: string): Promise<boolean> {
    return this.participants.some((p) => p.ticketId === ticketId && p.userId === userId);
  }

  async findTicketIdsByUserId(userId: string): Promise<string[]> {
    return this.participants.filter((p) => p.userId === userId).map((p) => p.ticketId);
  }

  seed(participant: TicketParticipant): void {
    this.participants.push(participant);
  }
}

/** Teams on tickets, in memory; `members` says who of each team counts (staff). */
export class MockTicketTeamParticipantRepository implements TicketTeamParticipantRepository {
  items: TicketTeamParticipant[] = [];
  members = new Map<string, string[]>();

  async save(participant: TicketTeamParticipant): Promise<void> {
    const i = this.items.findIndex((p) => p.ticketId === participant.ticketId && p.teamId === participant.teamId);
    if (i >= 0) this.items[i].role = participant.role;
    else this.items.push(participant);
  }

  async remove(ticketId: string, teamId: string): Promise<void> {
    this.items = this.items.filter((p) => !(p.ticketId === ticketId && p.teamId === teamId));
  }

  async removeAllOfTeam(teamId: string): Promise<void> {
    this.items = this.items.filter((p) => p.teamId !== teamId);
  }

  async findByTicketId(ticketId: string): Promise<TicketTeamParticipant[]> {
    return this.items.filter((p) => p.ticketId === ticketId);
  }

  async roleThroughTeams(ticketId: string, userId: string): Promise<ParticipantRole | null> {
    const roles = this.items.filter((p) => p.ticketId === ticketId && (this.members.get(p.teamId) ?? []).includes(userId)).map((p) => p.role);
    if (roles.includes(ParticipantRole.COLLABORATOR)) return ParticipantRole.COLLABORATOR;
    return roles.length ? ParticipantRole.FOLLOWER : null;
  }
}
