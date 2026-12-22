import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, MoreThanOrEqual, Repository } from 'typeorm';
import { TicketAssignee } from '../../../domain/ticket-assignees';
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

/**
 * The ticket's assignee rows that make it this person's: assigned to them, or to a live team of
 * theirs while they are staff of the workspace. Alias `a` names the rows; `person` is the parameter.
 */
const ASSIGNED_TO_PERSON_SQL = (a: string, person: string) => `SELECT 1 FROM ticket_assignees ${a}
  LEFT JOIN teams ${a}t ON ${a}t.id = ${a}."teamId" AND ${a}t."deletedAt" IS NULL
  LEFT JOIN team_members ${a}m ON ${a}m."teamId" = ${a}t.id
  LEFT JOIN workspace_members ${a}w ON ${a}w."userId" = ${a}m."userId" AND ${a}w."workspaceId" = ${a}t."workspaceId" AND ${a}w.role IN ('admin', 'supervisor', 'agent')
  WHERE ${a}."ticketId" = ticket.id AND (${a}."userId" = ${person} OR (${a}m."userId" = ${person} AND ${a}w.id IS NOT NULL))`;

@Injectable()
export class TypeOrmTicketRepository implements TicketRepository {
  /** The assignees each loaded ticket had when read: a save writes them only when they changed. */
  private readonly loadedAssignees = new WeakMap<Ticket, string>();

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
      await this.writeAssignees(manager, ticket);
    });
  }

  async findById(id: string): Promise<Ticket | null> {
    const model = await this.repository.findOne({
      where: { id },
      relations: ['tags', 'assignees'],
    });
    return model ? this.toDomain(model) : null;
  }

  async findByIdIncludingDeleted(id: string): Promise<Ticket | null> {
    const model = await this.repository.findOne({ where: { id }, relations: ['tags', 'assignees'], withDeleted: true });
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
      .leftJoinAndSelect('ticket.assignees', 'assignee')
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
    // The teams chosen and, with "mine", those of the person: either matches
    const teamConditions = [
      ...(filters.assignedTeamIds?.length ? ['ft."teamId" IN (:...assignedTeamIds)'] : []),
      ...(filters.teamsOfUserId ? ['ft."teamId" IN (SELECT mt."teamId" FROM team_members mt WHERE mt."userId" = :teamsOfUserId)'] : []),
    ];
    if (teamConditions.length) {
      qb.andWhere(`EXISTS (SELECT 1 FROM ticket_assignees ft WHERE ft."ticketId" = ticket.id AND (${teamConditions.join(' OR ')}))`, {
        ...(filters.assignedTeamIds?.length && { assignedTeamIds: filters.assignedTeamIds }),
        ...(filters.teamsOfUserId && { teamsOfUserId: filters.teamsOfUserId }),
      });
    }
    // Who has it: this person (directly or through a team of theirs, as assigneeId), or nobody
    if (filters.assigned?.toUserId || filters.assigned?.nobody) {
      const who = [
        ...(filters.assigned.toUserId ? [`EXISTS (${ASSIGNED_TO_PERSON_SQL('wa', ':assignedToUserId')})`] : []),
        ...(filters.assigned.nobody ? ['NOT EXISTS (SELECT 1 FROM ticket_assignees na WHERE na."ticketId" = ticket.id)'] : []),
      ];
      qb.andWhere(`(${who.join(' OR ')})`, filters.assigned.toUserId ? { assignedToUserId: filters.assigned.toUserId } : {});
    }
    if (filters.assigneeId && filters.assignedDirectly) {
      qb.andWhere('EXISTS (SELECT 1 FROM ticket_assignees fa WHERE fa."ticketId" = ticket.id AND fa."userId" = :assigneeId)', { assigneeId: filters.assigneeId });
    } else if (filters.assigneeId) {
      qb.andWhere(`EXISTS (${ASSIGNED_TO_PERSON_SQL('fa', ':assigneeId')})`, { assigneeId: filters.assigneeId });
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
        '(EXISTS (SELECT 1 FROM ticket_assignees sa LEFT JOIN teams sat ON sat.id = sa."teamId" AND sat."deletedAt" IS NULL LEFT JOIN team_members sam ON sam."teamId" = sat.id LEFT JOIN workspace_members saw ON saw."userId" = sam."userId" AND saw."workspaceId" = sat."workspaceId" AND saw.role IN (\'admin\', \'supervisor\', \'agent\') WHERE sa."ticketId" = ticket.id AND (sa."userId" = :agentUserId OR (sam."userId" = :agentUserId AND saw.id IS NOT NULL))) OR ticket.status IN (:...queueStatuses) OR ticket.id IN ' +
        '(SELECT tp."ticketId" FROM ticket_participants tp WHERE tp."userId" = :agentUserId)' +
        // Those a team of theirs follows or collaborates on, as roleThroughTeams reads them
        ' OR ticket.id IN (SELECT ttp."ticketId" FROM ticket_team_participants ttp JOIN teams tpt ON tpt.id = ttp."teamId" AND tpt."deletedAt" IS NULL JOIN team_members tpm ON tpm."teamId" = tpt.id AND tpm."userId" = :agentUserId JOIN workspace_members tpw ON tpw."userId" = tpm."userId" AND tpw."workspaceId" = tpt."workspaceId" AND tpw.role IN (\'admin\', \'supervisor\', \'agent\'))' +
        // The tickets they asked for, which they can always open (not those an integration registered through their API key)
        ' OR (ticket.reporterId = :agentUserId AND ticket.source <> :apiSource))',
        { agentUserId: filters.agentUserId, queueStatuses: QUEUE_STATUSES, apiSource: TicketSource.API },
      );
    }
    // Departments: the ones chosen, those without one, and the caller's own, any of them
    const departments = inListCondition('ticket.departmentId', filters.departmentIds, 'departmentIds');
    const mine = filters.departmentsOfUserId
      // In it directly or through one of its teams (a deleted team counts for nobody)
      ? `ticket.departmentId IN (SELECT dm."departmentId" FROM department_members dm WHERE dm."userId" = :departmentsOfUserId
          UNION SELECT dt."departmentId" FROM department_teams dt JOIN teams t ON t.id = dt."teamId" AND t."deletedAt" IS NULL
            JOIN team_members tm ON tm."teamId" = t.id WHERE tm."userId" = :departmentsOfUserId)`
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
      relations: ['tags', 'assignees'],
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
    await this.repository.manager.transaction(async (manager) => {
      // One writer at a time per ticket, so two changes of its assignees never interleave
      await manager.query(`SELECT id FROM tickets WHERE id = $1 FOR UPDATE`, [ticket.getId()]);
      await manager.save(model);
      // Only when this change touched them: a copy read before someone else's assignment keeps theirs
      if (this.loadedAssignees.get(ticket) !== assigneesKey(ticket.assignees)) {
        await this.writeAssignees(manager, ticket);
      }
    });
    this.loadedAssignees.set(ticket, assigneesKey(ticket.assignees));
  }

  async isAssignedTo(ticketId: string, userId: string): Promise<boolean> {
    const [row] = await this.repository.query(
      `SELECT 1 FROM ticket_assignees ta
        LEFT JOIN teams t ON t.id = ta."teamId" AND t."deletedAt" IS NULL
        LEFT JOIN team_members tm ON tm."teamId" = t.id
        LEFT JOIN workspace_members wm ON wm."userId" = tm."userId" AND wm."workspaceId" = t."workspaceId" AND wm.role IN ('admin', 'supervisor', 'agent')
       WHERE ta."ticketId" = $1 AND (ta."userId" = $2 OR (tm."userId" = $2 AND wm.id IS NOT NULL)) LIMIT 1`,
      [ticketId, userId],
    );
    return !!row;
  }

  async findIdsAssignedToTeam(teamId: string): Promise<string[]> {
    const rows: { ticketId: string }[] = await this.repository.query(`SELECT "ticketId" FROM ticket_assignees WHERE "teamId" = $1`, [teamId]);
    return rows.map((r) => r.ticketId);
  }

  /** The ticket's assignees as its list says, in its order: the rows are replaced. */
  private async writeAssignees(manager: EntityManager, ticket: Ticket): Promise<void> {
    await manager.query(`DELETE FROM ticket_assignees WHERE "ticketId" = $1`, [ticket.getId()]);
    for (const [position, assignee] of ticket.assignees.entries()) {
      await manager.query(
        `INSERT INTO ticket_assignees ("ticketId", "userId", "teamId", position) VALUES ($1, $2, $3, $4)`,
        [ticket.getId(), assignee.type === 'agent' ? assignee.id : null, assignee.type === 'team' ? assignee.id : null, position],
      );
    }
  }

  private toDomain(model: TicketModel): Ticket {
    const ticket = this.buildTicket(model);
    this.loadedAssignees.set(ticket, assigneesKey(ticket.assignees));
    return ticket;
  }

  private buildTicket(model: TicketModel): Ticket {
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
      assignees: [...(model.assignees ?? [])]
        .sort((a, b) => a.position - b.position)
        .map((a): TicketAssignee => (a.userId ? { type: 'agent', id: a.userId } : { type: 'team', id: a.teamId! })),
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

/** A list of assignees as one comparable value, in its order. */
function assigneesKey(assignees: TicketAssignee[]): string {
  return assignees.map((a) => `${a.type}:${a.id}`).join(',');
}
