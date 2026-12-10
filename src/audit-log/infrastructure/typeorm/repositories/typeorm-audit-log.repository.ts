import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ObjectLiteral, Repository, SelectQueryBuilder } from 'typeorm';
import { containsPattern, LIKE_ESCAPE, startsWithPattern } from '../../../../shared/infrastructure/typeorm/like-pattern';
import { AuditActorEntry, AuditActorRepository } from '../../../domain/repositories/audit-actor.repository';
import { STAFF_ROLES } from '../../../../workspace/domain/workspace-people';
import { PaginatedResult } from '../../../../shared/domain/paginated-result';
import { AuditLogEntry } from '../../../domain/entities/audit-log-entry';
import {
  AuditLogFilters,
  AuditLogRepository,
} from '../../../domain/repositories/audit-log.repository';
import { AuditActivityRepository } from '../../../domain/repositories/audit-activity.repository';
import { AuditLogEntryModel } from '../models/audit-log-entry.model';

const ACTOR_NAME = `LOWER(CONCAT_WS(' ', "user"."firstName", "user"."lastName"))`;

@Injectable()
export class TypeOrmAuditLogRepository implements AuditLogRepository, AuditActivityRepository, AuditActorRepository {
  constructor(
    @InjectRepository(AuditLogEntryModel)
    private readonly repository: Repository<AuditLogEntryModel>,
  ) {}

  async create(entry: AuditLogEntry): Promise<void> {
    await this.repository.save(this.toModel(entry));
  }

  async createMany(entries: AuditLogEntry[]): Promise<void> {
    if (entries.length === 0) return;
    // save() wraps the chunks in one transaction
    await this.repository.save(entries.map((e) => this.toModel(e)), { chunk: 500 });
  }

  async findAll(
    workspaceId: string | null,
    filters: AuditLogFilters,
    page: number,
    limit: number,
  ): Promise<PaginatedResult<AuditLogEntry>> {
    const qb = this.repository.createQueryBuilder('audit');

    if (workspaceId) {
      qb.where('audit.workspaceId = :workspaceId', { workspaceId });
    } else {
      qb.where('audit.workspaceId IS NULL');
    }

    this.applyFilters(qb, filters);

    const sortOrder = filters.sortOrder === 'ASC' ? 'ASC' : 'DESC';
    qb.orderBy('audit.createdAt', sortOrder);
    qb.skip((page - 1) * limit).take(limit);

    const [models, total] = await qb.getManyAndCount();

    return {
      items: models.map((m) => this.toDomain(m)),
      total,
      page,
      limit,
    };
  }

  async findLastActivityAt(workspaceId: string, entityType: string, entityId: string): Promise<Date | null> {
    const row = await this.repository
      .createQueryBuilder('audit')
      .select('MAX(audit.createdAt)', 'last')
      .where('audit.workspaceId = :workspaceId', { workspaceId })
      .andWhere('audit.entityType = :entityType', { entityType })
      .andWhere('audit.entityId = :entityId', { entityId })
      .andWhere('audit.userId IS NOT NULL')
      .getRawOne<{ last: Date | string | null }>();
    return row?.last ? new Date(row.last) : null;
  }

  async lookupActors(workspaceId: string, search: string, limit: number): Promise<AuditActorEntry[]> {
    const qb = this.actorQuery(workspaceId)
      // Who acted here: one probe per person on (workspaceId, userId, createdAt)
      .andWhere(`EXISTS (SELECT 1 FROM "audit_log_entries" "audit" WHERE "audit"."workspaceId" = :workspaceId AND "audit"."userId" = "user"."id")`);
    const text = search.trim().toLowerCase();
    if (text) {
      qb.andWhere(`(${ACTOR_NAME} ILIKE :contains ${LIKE_ESCAPE} OR LOWER("user"."email") ILIKE :contains ${LIKE_ESCAPE})`, { contains: containsPattern(text) })
        .addOrderBy(`CASE WHEN ${ACTOR_NAME} LIKE :starts ${LIKE_ESCAPE} OR LOWER("user"."email") LIKE :starts ${LIKE_ESCAPE} THEN 0 ELSE 1 END`, 'ASC')
        .setParameter('starts', startsWithPattern(text));
    }
    return qb
      // The team now, then the other members, then who is no longer one
      .addOrderBy(`CASE WHEN "member"."role" IN (:...staffRoles) THEN 0 WHEN "member"."role" IS NOT NULL THEN 1 ELSE 2 END`, 'ASC')
      .setParameter('staffRoles', [...STAFF_ROLES])
      .addOrderBy(ACTOR_NAME, 'ASC')
      .addOrderBy('"user"."id"', 'ASC')
      .limit(limit)
      .getRawMany();
  }

  async findActors(workspaceId: string, userIds: string[]): Promise<AuditActorEntry[]> {
    if (userIds.length === 0) return [];
    return this.actorQuery(workspaceId).andWhere('"user"."id" IN (:...userIds)', { userIds }).getRawMany();
  }

  /** People with their role in the workspace, null when they are not in it. */
  private actorQuery(workspaceId: string): SelectQueryBuilder<ObjectLiteral> {
    return this.repository.manager.createQueryBuilder()
      .from('users', 'user')
      .leftJoin('workspace_members', 'member', '"member"."userId" = "user"."id" AND "member"."workspaceId" = :workspaceId', { workspaceId })
      .select('"user"."id"', 'userId')
      .addSelect('"user"."firstName"', 'firstName')
      .addSelect('"user"."lastName"', 'lastName')
      .addSelect('"user"."email"', 'email')
      .addSelect('"member"."role"', 'role')
      .addSelect('"user"."isSystemAdmin"', 'isSystemAdmin');
  }

  async findAllUnscoped(
    filters: AuditLogFilters,
    page: number,
    limit: number,
  ): Promise<PaginatedResult<AuditLogEntry>> {
    const qb = this.repository.createQueryBuilder('audit');

    this.applyFilters(qb, filters);

    const sortOrder = filters.sortOrder === 'ASC' ? 'ASC' : 'DESC';
    qb.orderBy('audit.createdAt', sortOrder);
    qb.skip((page - 1) * limit).take(limit);

    const [models, total] = await qb.getManyAndCount();

    return {
      items: models.map((m) => this.toDomain(m)),
      total,
      page,
      limit,
    };
  }

  private applyFilters(qb: ReturnType<Repository<AuditLogEntryModel>['createQueryBuilder']>, filters: AuditLogFilters): void {
    if (filters.actions?.length) {
      qb.andWhere('audit.action IN (:...actions)', { actions: filters.actions });
    }
    if (filters.entityTypes?.length) {
      qb.andWhere('audit.entityType IN (:...entityTypes)', { entityTypes: filters.entityTypes });
    }
    if (filters.entityId) {
      qb.andWhere('audit.entityId = :entityId', { entityId: filters.entityId });
    }
    if (filters.categories?.length) {
      qb.andWhere('audit.category IN (:...categories)', { categories: filters.categories });
    }
    if (filters.levels?.length) {
      qb.andWhere('audit.level IN (:...levels)', { levels: filters.levels });
    }
    if (filters.sources?.length) {
      qb.andWhere('audit.source IN (:...sources)', { sources: filters.sources });
    }
    if (filters.userIds?.length) {
      qb.andWhere('audit.userId IN (:...userIds)', { userIds: filters.userIds });
    }
    if (filters.search) {
      qb.andWhere('(audit.entityId ILIKE :search OR CAST(audit.metadata AS text) ILIKE :search)', { search: `%${filters.search}%` });
    }
    if (filters.dateFrom) {
      qb.andWhere('audit.createdAt >= :dateFrom', { dateFrom: filters.dateFrom });
    }
    if (filters.dateTo) {
      qb.andWhere('audit.createdAt <= :dateTo', { dateTo: filters.dateTo });
    }
  }

  private toDomain(model: AuditLogEntryModel): AuditLogEntry {
    return new AuditLogEntry({
      id: model.id,
      action: model.action,
      entityType: model.entityType,
      entityId: model.entityId,
      userId: model.userId,
      workspaceId: model.workspaceId,
      metadata: model.metadata,
      category: model.category,
      level: model.level,
      source: model.source,
      createdAt: model.createdAt,
    });
  }

  private toModel(entry: AuditLogEntry): AuditLogEntryModel {
    const model = new AuditLogEntryModel();
    model.id = entry.getId();
    model.action = entry.action;
    model.entityType = entry.entityType;
    model.entityId = entry.entityId;
    model.userId = entry.userId;
    model.workspaceId = entry.workspaceId;
    model.metadata = entry.metadata;
    model.category = entry.category;
    model.level = entry.level;
    model.source = entry.source;
    return model;
  }
}
