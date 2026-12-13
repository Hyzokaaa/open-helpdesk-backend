import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository } from 'typeorm';
import { PaginatedResult } from '../../../../shared/domain/paginated-result';
import { Ticket } from '../../../domain/entities/ticket';
import { TicketPriority } from '../../../domain/enums/ticket-priority.enum';
import { TicketDiscardReason } from '../../../domain/enums/ticket-discard-reason.enum';
import { TicketSource } from '../../../domain/enums/ticket-source.enum';
import { TicketStatus } from '../../../domain/enums/ticket-status.enum';
import { parseTicketNumber } from '../../../domain/ticket-number';
import { CLOSED_STATUSES, QUEUE_STATUSES } from '../../../domain/ticket-status-behaviour';
import { firstFreeTicketReference, ticketReferenceFormatOf } from '../../../domain/ticket-reference';
import { WorkspaceTicketReference } from '../../../../workspace/domain/entities/workspace-ticket-reference';
import {
  TicketFilters,
  TicketRepository,
} from '../../../domain/repositories/ticket.repository';
import { TicketModel } from '../models/ticket.model';
import { inListCondition } from './in-list-condition';
import { TicketReopen } from '../../../domain/ticket-reopen';
import { CustomerNotices, cleanCustomerNotices } from '../../../domain/customer-notices';
import { TeamNotices, cleanTeamNotices } from '../../../domain/team-notices';
import { TagModel } from '../../../../tag/infrastructure/typeorm/models/tag.model';

/** `followsMailbox` in SQL, for a jsonb `customerNotices` column. */
const FOLLOWS_MAILBOX_SQL = (column: string) =>
  `COALESCE(${column}->'setBy'->>'by', 'mailbox') = 'mailbox'`;

@Injectable()
export class TypeOrmTicketRepository implements TicketRepository {
  constructor(
    @InjectRepository(TicketModel)
    private readonly repository: Repository<TicketModel>,
  ) {}

  async create(ticket: Ticket): Promise<void> {
    await this.repository.manager.transaction(async (manager) => {
      await manager.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [
        ticket.workspaceId,
      ]);

      const [{ max }] = await manager.query(
        `SELECT COALESCE(MAX("ticketNumber"), 0) as max FROM tickets WHERE "workspaceId" = $1`,
        [ticket.workspaceId],
      );

      // The reference is fixed now, in the workspace's current format and with the reference the
      // ticket's organization has now; neither changing later rewrites it. A number whose code an
      // imported ticket already holds, with or without an organization, is skipped: the number is
      // internal, the reference is what people see, and its code must stay unique.
      const [settings] = await manager.query(
        `SELECT style, prefix, secret, "includeOrganization" FROM workspace_ticket_references WHERE "workspaceId" = $1`,
        [ticket.workspaceId],
      );
      const format = ticketReferenceFormatOf(settings ? new WorkspaceTicketReference({ workspaceId: ticket.workspaceId, ...settings }) : null);
      const [organization] = format.includeOrganization && ticket.organizationId
        ? await manager.query(
          `SELECT reference FROM organizations WHERE id = $1 AND "workspaceId" = $2 AND "deletedAt" IS NULL`,
          [ticket.organizationId, ticket.workspaceId],
        )
        : [];
      const free = await firstFreeTicketReference(
        Number(max) + 1,
        format,
        organization?.reference ?? null,
        async (reference, withoutOrganization) => {
          // The code under any organization: prefixes and codes are letters and digits only, so the
          // pattern has no wildcard of its own
          const code = withoutOrganization.slice(withoutOrganization.indexOf('-') + 1);
          const [taken] = await manager.query(
            `SELECT 1 FROM tickets WHERE "workspaceId" = $1 AND (reference = $2 OR reference = $3 OR reference LIKE $4) LIMIT 1`,
            [ticket.workspaceId, reference, withoutOrganization, `${format.prefix}-%-${code}`],
          );
          return !!taken;
        },
      );
      ticket.ticketNumber = free.ticketNumber;
      ticket.reference = free.reference;

      const model = this.toModel(ticket);
      // Its creation is its first activity (an import keeps the original date); the history moves it on
      model.lastActivityAt = ticket.lastActivityAt ?? ticket.createdAt ?? new Date();
      model.tags = ticket.tagIds.map((id) => {
        const tag = new TagModel();
        tag.id = id;
        return tag;
      });
      await manager.save(model);
    });
  }

  async findById(id: string): Promise<Ticket | null> {
    const model = await this.repository.findOne({
      where: { id },
      relations: ['tags'],
    });
    return model ? this.toDomain(model) : null;
  }

  async findByIdIncludingDeleted(id: string): Promise<Ticket | null> {
    const model = await this.repository.findOne({ where: { id }, relations: ['tags'], withDeleted: true });
    return model ? this.toDomain(model) : null;
  }

  async findAll(
    workspaceId: string,
    filters: TicketFilters,
    page: number,
    limit: number,
  ): Promise<PaginatedResult<Ticket>> {
    const qb = this.repository
      .createQueryBuilder('ticket')
      .leftJoinAndSelect('ticket.tags', 'tag')
      .where('ticket.workspaceId = :workspaceId', { workspaceId });

    if (filters.search) {
      const search = filters.search.trim();
      // A ticket is found by its stored reference (whatever format it was created with), by the
      // internal counter a reference reads as, or by text. References are stored in upper case.
      const references = filters.referenceCandidates?.length ? filters.referenceCandidates : [search.toUpperCase()];
      const ticketNumber = filters.ticketNumber !== undefined ? filters.ticketNumber : parseTicketNumber(search);
      qb.andWhere(
        `(ticket.reference IN (:...references)${ticketNumber !== null ? ' OR ticket.ticketNumber = :ticketNumber' : ''}`
          + ' OR ticket.name ILIKE :search OR ticket.description ILIKE :search)',
        { references, ticketNumber, search: `%${search}%` },
      );
    }
    const inList = (column: string, values: (string | null)[] | undefined, param: string) => {
      const condition = inListCondition(column, values, param);
      if (condition) qb.andWhere(condition.sql, condition.params);
    };
    inList('ticket.status', filters.statuses, 'statuses');
    inList('ticket.statusId', filters.statusIds, 'statusIds');
    if (filters.excludeStatus) {
      const excluded = filters.excludeStatus.split(',');
      qb.andWhere('ticket.status NOT IN (:...excluded)', { excluded });
    }
    inList('ticket.priority', filters.priorities, 'priorities');
    if (filters.assigneeId) {
      qb.andWhere('ticket.assigneeId = :assigneeId', {
        assigneeId: filters.assigneeId,
      });
    }
    if (filters.reporterId) {
      qb.andWhere('ticket.reporterId = :reporterId', {
        reporterId: filters.reporterId,
      });
    }
    if (filters.registeredById) {
      qb.andWhere('ticket.registeredById = :registeredById', {
        registeredById: filters.registeredById,
      });
    }
    if (filters.agentUserId) {
      qb.andWhere(
        '(ticket.assigneeId = :agentUserId OR ticket.status IN (:...queueStatuses) OR ticket.id IN ' +
        '(SELECT tp."ticketId" FROM ticket_participants tp WHERE tp."userId" = :agentUserId))',
        { agentUserId: filters.agentUserId, queueStatuses: QUEUE_STATUSES },
      );
    }
    // Departments: the ones chosen, those without one, and the caller's own, any of them
    const departments = inListCondition('ticket.departmentId', filters.departmentIds, 'departmentIds');
    const mine = filters.departmentsOfUserId
      ? 'ticket.departmentId IN (SELECT dm."departmentId" FROM department_members dm WHERE dm."userId" = :departmentsOfUserId)'
      : null;
    if (departments || mine) {
      qb.andWhere(`(${[departments?.sql, mine].filter(Boolean).join(' OR ')})`, {
        ...departments?.params,
        ...(mine ? { departmentsOfUserId: filters.departmentsOfUserId } : {}),
      });
    }
    inList('ticket.organizationId', filters.organizationIds, 'organizationIds');
    if (filters.projectId) {
      qb.andWhere('ticket.projectId = :projectId', {
        projectId: filters.projectId,
      });
    }
    inList('ticket.categoryId', filters.categoryIds, 'categoryIds');
    if (filters.reopened) qb.andWhere('ticket.reopenCount > 0');
    if (filters.tagIds && filters.tagIds.length > 0) {
      qb.andWhere(
        'ticket.id IN ' +
          qb
            .subQuery()
            .select('tt.ticketsId')
            .from('ticket_tag', 'tt')
            .where('tt.tagsId IN (:...tagIds)')
            .getQuery(),
        { tagIds: filters.tagIds },
      );
    }

    const VALID_SORT_FIELDS: Record<string, { col: string; lower: boolean }> = {
      ticketNumber: { col: 'ticket.ticketNumber', lower: false },
      name: { col: 'ticket.name', lower: true },
      priority: { col: 'ticket.priority', lower: false },
      status: { col: 'ticket.status', lower: false },
      category: { col: 'ticket.categoryId', lower: false },
      categoryId: { col: 'ticket.categoryId', lower: false },
      createdAt: { col: 'ticket.createdAt', lower: false },
      lastActivityAt: { col: 'ticket.lastActivityAt', lower: false },
      organization: { col: 'ticket.organizationId', lower: false },
      organizationId: { col: 'ticket.organizationId', lower: false },
      department: { col: 'ticket.departmentId', lower: false },
      departmentId: { col: 'ticket.departmentId', lower: false },
    };

    const field = VALID_SORT_FIELDS[filters.sortBy ?? ''] ?? { col: 'ticket.createdAt', lower: false };
    const sortOrder = filters.sortOrder === 'ASC' ? 'ASC' : 'DESC';
    if (field.lower) {
      qb.addSelect(`LOWER(${field.col})`, 'sort_key');
      qb.orderBy('sort_key', sortOrder);
    } else {
      qb.orderBy(field.col, sortOrder);
    }
    qb.skip((page - 1) * limit).take(limit);

    const [models, total] = await qb.getManyAndCount();

    return {
      items: models.map((m) => this.toDomain(m)),
      total,
      page,
      limit,
    };
  }

  async softDelete(id: string): Promise<void> {
    await this.repository.softDelete(id);
  }

  async findByReference(workspaceId: string, reference: string): Promise<Ticket | null> {
    const model = await this.repository.findOne({
      where: { workspaceId, reference },
      relations: ['tags'],
    });
    return model ? this.toDomain(model) : null;
  }

  async countByWorkspaceIdSince(workspaceId: string, since: Date): Promise<number> {
    return this.repository.count({
      where: { workspaceId, createdAt: MoreThanOrEqual(since) },
      withDeleted: false,
    });
  }

  async setTeamNotices(ticketId: string, notices: TeamNotices): Promise<void> {
    await this.repository
      .createQueryBuilder()
      .update(TicketModel)
      // A settings change is not activity on the ticket: lists sorted by last update keep their order
      .set({ teamNotices: () => 'CAST(:notices AS jsonb)', updatedAt: () => '"updatedAt"' })
      .setParameter('notices', JSON.stringify(notices))
      .where('id = :ticketId', { ticketId })
      .execute();
  }

  async setCustomerNoticesOfOpenByMailbox(workspaceId: string, mailboxId: string, notices: CustomerNotices): Promise<number> {
    const result = await this.repository
      .createQueryBuilder()
      .update(TicketModel)
      .set({
        // Bound as a parameter: TypeORM's typing of a jsonb column does not accept the value object directly
        customerNotices: () => 'CAST(:notices AS jsonb)',
        // A settings change is not activity on the ticket: lists sorted by last update keep their order
        updatedAt: () => '"updatedAt"',
      })
      .where('"workspaceId" = :workspaceId', { workspaceId })
      .andWhere('"mailboxId" = :mailboxId', { mailboxId })
      .andWhere('status NOT IN (:...closed)', { closed: CLOSED_STATUSES })
      .andWhere('"deletedAt" IS NULL')
      .andWhere(FOLLOWS_MAILBOX_SQL('"customerNotices"'))
      .setParameter('notices', JSON.stringify(notices))
      .execute();
    return result.affected ?? 0;
  }

  async countOpenByMailbox(workspaceId: string): Promise<Map<string, number>> {
    // One grouped query for every mailbox of the list; soft-deleted tickets are left out by TypeORM
    const rows: { mailboxId: string; count: string }[] = await this.repository
      .createQueryBuilder('ticket')
      .select('ticket.mailboxId', 'mailboxId')
      .addSelect('COUNT(*)', 'count')
      .where('ticket.workspaceId = :workspaceId', { workspaceId })
      .andWhere('ticket.mailboxId IS NOT NULL')
      .andWhere('ticket.status NOT IN (:...closed)', { closed: CLOSED_STATUSES })
      .andWhere(FOLLOWS_MAILBOX_SQL('ticket."customerNotices"'))
      .groupBy('ticket.mailboxId')
      .getRawMany();
    return new Map(rows.map((r) => [r.mailboxId, Number(r.count)]));
  }

  async update(ticket: Ticket): Promise<void> {
    const model = this.toModel(ticket);
    model.tags = ticket.tagIds.map((id) => {
      const tag = new TagModel();
      tag.id = id;
      return tag;
    });
    await this.repository.save(model);
  }

  private toDomain(model: TicketModel): Ticket {
    return new Ticket({
      id: model.id,
      name: model.name,
      description: model.description,
      priority: model.priority as TicketPriority,
      status: model.status as TicketStatus,
      statusId: model.statusId,
      categoryId: model.categoryId ?? '',
      workspaceId: model.workspaceId,
      reporterId: model.reporterId,
      assigneeId: model.assigneeId,
      firstResponseAt: model.firstResponseAt,
      resolvedAt: model.resolvedAt,
      resolvedById: model.resolvedById,
      createdAt: model.createdAt,
      lastActivityAt: model.lastActivityAt ?? null,
      deletedAt: model.deletedAt,
      ticketNumber: model.ticketNumber,
      reference: model.reference ?? null,
      tagIds: model.tags ? model.tags.map((t) => t.id) : [],
      customFields: model.customFields ?? {},
      customerNotices: cleanCustomerNotices(model.customerNotices),
      teamNotices: cleanTeamNotices(model.teamNotices),
      discardReason: model.discardReason as TicketDiscardReason | null,
      firstResponseBreached: model.firstResponseBreached ?? false,
      resolutionBreached: model.resolutionBreached ?? false,
      slaPausedAt: model.slaPausedAt ?? null,
      slaPausedSeconds: model.slaPausedSeconds ?? 0,
      excludedFromMetrics: model.excludedFromMetrics ?? false,
      departmentId: model.departmentId ?? null,
      organizationId: model.organizationId ?? null,
      projectId: model.projectId ?? null,
      source: model.source as TicketSource,
      registeredById: model.registeredById ?? null,
      mailboxId: model.mailboxId ?? null,
      receivedAddress: model.receivedAddress ?? null,
      originDate: model.originDate ?? null,
      descriptionEditedAt: model.descriptionEditedAt ?? null,
      firstResolvedAt: model.firstResolvedAt ?? null,
      reopenCount: model.reopenCount ?? 0,
      lastReopen: (model.lastReopen as unknown as TicketReopen | null) ?? null,
      followUpOfId: model.followUpOfId ?? null,
    });
  }

  private toModel(ticket: Ticket): TicketModel {
    const model = new TicketModel();
    model.id = ticket.getId();
    model.name = ticket.name;
    model.description = ticket.description;
    model.priority = ticket.priority;
    model.status = ticket.status;
    model.statusId = ticket.statusId;
    model.categoryId = ticket.categoryId;
    model.workspaceId = ticket.workspaceId;
    model.reporterId = ticket.reporterId;
    model.assigneeId = ticket.assigneeId;
    model.firstResponseAt = ticket.firstResponseAt;
    model.resolvedAt = ticket.resolvedAt;
    model.resolvedById = ticket.resolvedById;
    model.ticketNumber = ticket.ticketNumber;
    model.reference = ticket.reference;
    model.customFields = ticket.customFields;
    model.customerNotices = ticket.customerNotices as unknown as Record<string, unknown>;
    model.teamNotices = ticket.teamNotices as unknown as Record<string, unknown>;
    model.discardReason = ticket.discardReason;
    model.firstResponseBreached = ticket.firstResponseBreached;
    model.resolutionBreached = ticket.resolutionBreached;
    model.slaPausedAt = ticket.slaPausedAt;
    model.slaPausedSeconds = ticket.slaPausedSeconds;
    model.excludedFromMetrics = ticket.excludedFromMetrics;
    model.departmentId = ticket.departmentId;
    model.organizationId = ticket.organizationId;
    model.projectId = ticket.projectId;
    model.source = ticket.source;
    model.registeredById = ticket.registeredById;
    model.mailboxId = ticket.mailboxId;
    model.receivedAddress = ticket.receivedAddress;
    model.originDate = ticket.originDate;
    model.descriptionEditedAt = ticket.descriptionEditedAt;
    model.firstResolvedAt = ticket.firstResolvedAt;
    model.reopenCount = ticket.reopenCount;
    model.lastReopen = ticket.lastReopen as unknown as Record<string, unknown> | null;
    model.followUpOfId = ticket.followUpOfId;
    return model;
  }
}
