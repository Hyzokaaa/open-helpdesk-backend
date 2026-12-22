import { Column, CreateDateColumn, Entity, Index, ManyToOne, PrimaryColumn, Unique } from 'typeorm';
import { TicketModel } from './ticket.model';
import { TeamModel } from '../../../../team/infrastructure/typeorm/models/team.model';

@Entity('ticket_team_participants')
@Unique(['ticketId', 'teamId'])
@Index('IDX_ticket_team_participants_team', ['teamId'])
export class TicketTeamParticipantModel {
  @PrimaryColumn()
  id!: string;

  @Column()
  ticketId!: string;

  @ManyToOne(() => TicketModel, { onDelete: 'CASCADE' })
  ticket!: TicketModel;

  @Column()
  teamId!: string;

  @ManyToOne(() => TeamModel, { onDelete: 'CASCADE' })
  team!: TeamModel;

  @Column({ default: 'follower' })
  role!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
