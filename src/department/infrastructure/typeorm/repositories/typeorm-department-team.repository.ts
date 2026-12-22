import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DepartmentTeam } from '../../../domain/entities/department-team';
import { DepartmentTeamRepository } from '../../../domain/repositories/department-team.repository';
import { DepartmentTeamModel } from '../models/department-team.model';

@Injectable()
export class TypeOrmDepartmentTeamRepository implements DepartmentTeamRepository {
  constructor(
    @InjectRepository(DepartmentTeamModel)
    private readonly repository: Repository<DepartmentTeamModel>,
  ) {}

  async create(link: DepartmentTeam): Promise<void> {
    const model = new DepartmentTeamModel();
    model.id = link.getId();
    model.departmentId = link.departmentId;
    model.teamId = link.teamId;
    await this.repository.save(model);
  }

  async delete(departmentId: string, teamId: string): Promise<void> {
    await this.repository.delete({ departmentId, teamId });
  }

  async findByDepartmentId(departmentId: string): Promise<DepartmentTeam[]> {
    const models = await this.repository
      .createQueryBuilder('dt')
      .innerJoin('dt.team', 'team')
      .where('dt.departmentId = :departmentId', { departmentId })
      .andWhere('team.deletedAt IS NULL')
      .getMany();
    return models.map((m) => this.toDomain(m));
  }

  async findByTeamId(teamId: string): Promise<DepartmentTeam[]> {
    const models = await this.repository.findBy({ teamId });
    return models.map((m) => this.toDomain(m));
  }

  private toDomain(model: DepartmentTeamModel): DepartmentTeam {
    return new DepartmentTeam({ id: model.id, departmentId: model.departmentId, teamId: model.teamId });
  }
}
