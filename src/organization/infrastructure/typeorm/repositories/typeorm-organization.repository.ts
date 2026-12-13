import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Organization } from '../../../domain/entities/organization';
import { OrganizationFilters, OrganizationRepository } from '../../../domain/repositories/organization.repository';
import { PaginatedResult } from '../../../../shared/domain/paginated-result';
import { ConflictError } from '../../../../shared/domain/errors';
import { isUniqueViolation } from '../../../../shared/infrastructure/typeorm/unique-violation';
import { OrganizationModel } from '../models/organization.model';

@Injectable()
export class TypeOrmOrganizationRepository implements OrganizationRepository {
  constructor(
    @InjectRepository(OrganizationModel)
    private readonly repository: Repository<OrganizationModel>,
  ) {}

  async create(org: Organization): Promise<void> {
    await this.save(org);
  }

  async findById(id: string): Promise<Organization | null> {
    const model = await this.repository.findOneBy({ id });
    return model ? this.toDomain(model) : null;
  }

  async findByWorkspaceId(workspaceId: string): Promise<Organization[]> {
    const models = await this.repository.find({
      where: { workspaceId },
      order: { name: 'ASC' },
    });
    return models.map((m) => this.toDomain(m));
  }

  async findPage(workspaceId: string, filters: OrganizationFilters, page: number, limit: number): Promise<PaginatedResult<Organization>> {
    const qb = this.repository
      .createQueryBuilder('org')
      .where('org.workspaceId = :workspaceId', { workspaceId });
    if (filters.reference) qb.andWhere('org.reference = :reference', { reference: filters.reference });
    // % and _ are searched as typed, not as wildcards
    if (filters.search) qb.andWhere("org.name ILIKE :search ESCAPE '\\'", { search: `%${filters.search.replace(/[\\%_]/g, '\\$&')}%` });
    if (filters.domain) qb.andWhere('org.domains @> :domain', { domain: JSON.stringify([filters.domain]) });

    const [models, total] = await qb
      .orderBy('org.name', 'ASC')
      .addOrderBy('org.id', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items: models.map((m) => this.toDomain(m)), total, page, limit };
  }

  async findByDomainAndWorkspace(domain: string, workspaceId: string): Promise<Organization | null> {
    const model = await this.repository
      .createQueryBuilder('org')
      .where('org.workspaceId = :workspaceId', { workspaceId })
      .andWhere('org.domains @> :domain', { domain: JSON.stringify([domain.toLowerCase()]) })
      .getOne();
    return model ? this.toDomain(model) : null;
  }

  async findByReference(workspaceId: string, reference: string): Promise<Organization | null> {
    const model = await this.repository.findOneBy({ workspaceId, reference });
    return model ? this.toDomain(model) : null;
  }

  async update(org: Organization): Promise<void> {
    await this.save(org);
  }

  /** The reference is checked before saving; two saves at once can still meet at the unique index. */
  private async save(org: Organization): Promise<void> {
    try {
      await this.repository.save(this.toModel(org));
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictError('Another organization already has this reference', 'organization-reference-taken');
      }
      throw error;
    }
  }

  async softDelete(id: string): Promise<void> {
    await this.repository.softDelete(id);
  }

  private toDomain(model: OrganizationModel): Organization {
    return new Organization({
      id: model.id,
      name: model.name,
      description: model.description,
      notes: model.notes,
      logo: model.logo,
      icon: model.icon ?? null,
      domains: model.domains,
      reference: model.reference ?? null,
      workspaceId: model.workspaceId,
    });
  }

  private toModel(org: Organization): OrganizationModel {
    const model = new OrganizationModel();
    model.id = org.getId();
    model.name = org.name;
    model.description = org.description;
    model.notes = org.notes;
    model.logo = org.logo;
    model.icon = org.icon;
    model.domains = org.domains;
    model.reference = org.reference;
    model.workspaceId = org.workspaceId;
    return model;
  }
}
