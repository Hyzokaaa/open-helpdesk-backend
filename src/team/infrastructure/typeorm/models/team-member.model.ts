import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryColumn,
  Unique,
} from 'typeorm';
import { TeamModel } from './team.model';
import { UserModel } from '../../../../user/infrastructure/typeorm/models/user.model';

@Entity('team_members')
@Unique(['teamId', 'userId'])
export class TeamMemberModel {
  @PrimaryColumn()
  id!: string;

  @ManyToOne(() => TeamModel, { onDelete: 'CASCADE' })
  team!: TeamModel;

  @Column()
  teamId!: string;

  @ManyToOne(() => UserModel)
  user!: UserModel;

  @Column()
  userId!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
