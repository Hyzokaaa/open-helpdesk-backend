import { TicketTeamParticipant } from '../entities/ticket-team-participant';
import { ParticipantRole } from '../enums/participant-role.enum';

export interface TicketTeamParticipantRepository {
  /** Adds the team, or changes its role when it is already on the ticket. */
  save(participant: TicketTeamParticipant): Promise<void>;
  remove(ticketId: string, teamId: string): Promise<void>;
  /** Takes the team off every ticket it follows or collaborates on (it was deleted). */
  removeAllOfTeam(teamId: string): Promise<void>;
  /** Its teams, deleted ones left out. */
  findByTicketId(ticketId: string): Promise<TicketTeamParticipant[]>;
  /**
   * The strongest part this person has on the ticket through its teams (a collaborator one beats a
   * follower one): only staff of the workspace in teams that are not deleted. Null for none.
   */
  roleThroughTeams(ticketId: string, userId: string): Promise<ParticipantRole | null>;
}
