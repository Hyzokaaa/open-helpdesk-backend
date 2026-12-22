import { CreateDateColumn, Column, Entity, ManyToOne, PrimaryColumn, Unique } from 'typeorm';
import { DepartmentModel } from './department.model';
import { TeamModel } from '../../../../team/infrastructure/typeorm/models/team.model';

@Entity('department_teams')
@Unique(['departmentId', 'teamId'])
export class DepartmentTeamModel {
  @PrimaryColumn()
  id!: string;

  @ManyToOne(() => DepartmentModel, { onDelete: 'CASCADE' })
  department!: DepartmentModel;

  @Column()
  departmentId!: string;

  @ManyToOne(() => TeamModel, { onDelete: 'CASCADE' })
  team!: TeamModel;

  @Column()
  teamId!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
