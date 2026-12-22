import { Check, Column, Entity, Index, ManyToOne, PrimaryColumn } from 'typeorm';
import { TicketModel } from './ticket.model';
import { UserModel } from '../../../../user/infrastructure/typeorm/models/user.model';
import { TeamModel } from '../../../../team/infrastructure/typeorm/models/team.model';

/** One agent or one team a ticket is assigned to; `position` keeps the order they were added in. */
@Entity('ticket_assignees')
@Check('CHK_ticket_assignees_one', '("userId" IS NULL) <> ("teamId" IS NULL)')
@Index('UQ_ticket_assignees_user', ['ticketId', 'userId'], { unique: true, where: '"userId" IS NOT NULL' })
@Index('UQ_ticket_assignees_team', ['ticketId', 'teamId'], { unique: true, where: '"teamId" IS NOT NULL' })
@Index('IDX_ticket_assignees_user', ['userId'])
@Index('IDX_ticket_assignees_team', ['teamId'])
export class TicketAssigneeModel {
  @ManyToOne(() => TicketModel, (ticket) => ticket.assignees, { onDelete: 'CASCADE' })
  ticket!: TicketModel;

  @PrimaryColumn()
  ticketId!: string;

  @ManyToOne(() => UserModel, { nullable: true, onDelete: 'CASCADE' })
  user!: UserModel | null;

  @Column({ type: 'varchar', nullable: true })
  userId!: string | null;

  @ManyToOne(() => TeamModel, { nullable: true, onDelete: 'CASCADE' })
  team!: TeamModel | null;

  @Column({ type: 'varchar', nullable: true })
  teamId!: string | null;

  /** Its place in the ticket's list; with the ticket, the row's key (the list is written whole). */
  @PrimaryColumn({ type: 'int' })
  position!: number;
}
