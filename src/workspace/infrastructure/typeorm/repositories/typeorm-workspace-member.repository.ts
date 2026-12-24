import { Injectable } from '@nestjs/common';
import { containsPattern, LIKE_ESCAPE, startsWithPattern } from '../../../../shared/infrastructure/typeorm/like-pattern';
import { AccountStaffMembership, AccountWorkspaceStaff, STAFF_ROLES, WorkspaceMemberCounts, WorkspacePersonEntry } from '../../../domain/workspace-people';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository, SelectQueryBuilder } from 'typeorm';
import { PaginatedResult } from '../../../../shared/domain/paginated-result';
import {
  ContactDirectoryFilter, ContactDirectoryOrigin, ContactDirectorySortField, MemberDirectoryFilter,
  StaffDirectoryFilter, StaffDirectorySortField, StaffDirectoryStatus, WorkspacePersonRow,
} from '../../../domain/workspace-people-directory';

const PERSON_NAME = `LOWER(CONCAT_WS(' ', "user"."firstName", "user"."lastName"))`;
import { WorkspaceMember } from '../../../domain/entities/workspace-member';
import { WorkspaceRole } from '../../../domain/enums/workspace-role.enum';
import { WorkspaceMemberRepository } from '../../../domain/repositories/workspace-member.repository';
import { WorkspaceMemberModel } from '../models/workspace-member.model';
import { WorkspaceModel } from '../models/workspace.model';
import { UserModel } from '../../../../user/infrastructure/typeorm/models/user.model';
import { TicketCustomerNotice } from '../../../../ticket/domain/enums/ticket-customer-notice.enum';

@Injectable()
export class TypeOrmWorkspaceMemberRepository implements WorkspaceMemberRepository {
  constructor(
    @InjectRepository(WorkspaceMemberModel)
    private readonly repository: Repository<WorkspaceMemberModel>,
  ) {}

  async lookupStaff(workspaceId: string, search: string, limit: number): Promise<WorkspacePersonEntry[]> {
    const qb = this.entryQuery(workspaceId)
      .andWhere('"member"."role" IN (:...roles)', { roles: [...STAFF_ROLES] })
      .andWhere('"member"."suspended" = false');
    return this.lookupBy(qb, search, limit);
  }

  async lookupPeople(workspaceId: string, search: string, limit: number): Promise<WorkspacePersonEntry[]> {
    const qb = this.entryQuery(workspaceId)
      // Contacts first: the pickers that use it are for customers, the staff may join them
      .addOrderBy(`CASE WHEN "member"."role" = '${WorkspaceRole.USER}' THEN 0 ELSE 1 END`, 'ASC');
    return this.lookupBy(qb, search, limit);
  }

  async lookupOrganizationContacts(workspaceId: string, organizationId: string, search: string, limit: number): Promise<WorkspacePersonEntry[]> {
    const qb = this.entryQuery(workspaceId)
      .andWhere('"member"."role" = :contactRole', { contactRole: WorkspaceRole.USER })
      .andWhere('"member"."suspended" = false')
      .andWhere('"member"."organizationId" = :organizationId', { organizationId });
    return this.lookupBy(qb, search, limit);
  }

  async findPeople(workspaceId: string, userIds: string[]): Promise<WorkspacePersonEntry[]> {
    if (userIds.length === 0) return [];
    return this.entryQuery(workspaceId)
      .andWhere('"member"."userId" IN (:...userIds)', { userIds })
      .getRawMany();
  }

  async findPersonByEmail(workspaceId: string, email: string): Promise<WorkspacePersonEntry | null> {
    const found = await this.entryQuery(workspaceId)
      .andWhere('LOWER("user"."email") = :email', { email: email.trim().toLowerCase() })
      .getRawOne();
    return found ?? null;
  }

  /** The workspace's members as pickers show them: who, their role and photo. */
  private entryQuery(workspaceId: string): SelectQueryBuilder<WorkspaceMemberModel> {
    return this.repository.createQueryBuilder('member')
      .innerJoin('users', 'user', '"user"."id" = "member"."userId"')
      .select('"member"."userId"', 'userId')
      .addSelect('"user"."firstName"', 'firstName')
      .addSelect('"user"."lastName"', 'lastName')
      .addSelect('"user"."email"', 'email')
      .addSelect('"member"."role"', 'role')
      .addSelect('"user"."avatarKey"', 'avatarKey')
      // A contact's organization, which tells namesakes apart where emails are not shown
      .leftJoin('organizations', 'organization', '"organization"."id" = "member"."organizationId" AND "organization"."deletedAt" IS NULL')
      .addSelect('"organization"."name"', 'organizationName')
      .where('"member"."workspaceId" = :workspaceId', { workspaceId });
  }

  /** Those holding the text, the ones starting with it first, then by name (all by name when empty). */
  private lookupBy(qb: SelectQueryBuilder<WorkspaceMemberModel>, search: string, limit: number): Promise<WorkspacePersonEntry[]> {
    const name = PERSON_NAME;
    const text = search.trim().toLowerCase();
    if (text) {
      qb.andWhere(`(${name} ILIKE :contains ${LIKE_ESCAPE} OR LOWER("user"."email") ILIKE :contains ${LIKE_ESCAPE})`, { contains: containsPattern(text) })
        // Those whose name or email starts with it before those that only contain it
        .addOrderBy(`CASE WHEN ${name} LIKE :starts ${LIKE_ESCAPE} OR LOWER("user"."email") LIKE :starts ${LIKE_ESCAPE} THEN 0 ELSE 1 END`, 'ASC')
        .setParameter('starts', startsWithPattern(text));
    }
    return qb.addOrderBy(name, 'ASC').addOrderBy('"member"."userId"', 'ASC').limit(limit).getRawMany();
  }

  async findStaffPage(workspaceId: string, filter: StaffDirectoryFilter): Promise<PaginatedResult<WorkspacePersonRow>> {
    const qb = this.personQuery(workspaceId, filter.search)
      .andWhere('"member"."role" IN (:...roles)', { roles: filter.role ? [filter.role] : [...STAFF_ROLES] });
    if (filter.status === StaffDirectoryStatus.ACTIVE) qb.andWhere('"member"."suspended" = false');
    if (filter.status === StaffDirectoryStatus.SUSPENDED) qb.andWhere('"member"."suspended" = true');
    const sorts: Record<StaffDirectorySortField, string> = {
      [StaffDirectorySortField.NAME]: PERSON_NAME,
      [StaffDirectorySortField.EMAIL]: 'LOWER("user"."email")',
      // By rank, not alphabetically: admins, then supervisors, then agents
      [StaffDirectorySortField.ROLE]: `CASE "member"."role" WHEN 'admin' THEN 0 WHEN 'supervisor' THEN 1 ELSE 2 END`,
      [StaffDirectorySortField.JOINED_AT]: '"member"."createdAt"',
    };
    return this.personPage(qb, sorts[filter.sortBy], filter);
  }

  async findContactsPage(workspaceId: string, filter: ContactDirectoryFilter): Promise<PaginatedResult<WorkspacePersonRow>> {
    const qb = this.personQuery(workspaceId, filter.search)
      .andWhere('"member"."role" = :contactRole', { contactRole: WorkspaceRole.USER });
    if (filter.organizationId) qb.andWhere('"member"."organizationId" = :organizationId', { organizationId: filter.organizationId });
    if (filter.origin === ContactDirectoryOrigin.EMAIL) qb.andWhere('"user"."autoCreated" = true');
    if (filter.origin === ContactDirectoryOrigin.INVITED) qb.andWhere('"user"."autoCreated" = false');
    if (filter.emailsStopped) qb.andWhere('"member"."emailsDisabled" = true');
    const sorts: Record<ContactDirectorySortField, string> = {
      [ContactDirectorySortField.NAME]: PERSON_NAME,
      [ContactDirectorySortField.EMAIL]: 'LOWER("user"."email")',
      [ContactDirectorySortField.ORGANIZATION]: 'LOWER("organization"."name")',
      [ContactDirectorySortField.ORIGIN]: '"user"."autoCreated"',
      [ContactDirectorySortField.JOINED_AT]: '"member"."createdAt"',
    };
    return this.personPage(qb, sorts[filter.sortBy], filter);
  }

  async findMembersPage(workspaceId: string, filter: MemberDirectoryFilter): Promise<PaginatedResult<WorkspacePersonRow>> {
    const qb = this.personQuery(workspaceId, filter.search);
    if (filter.role) qb.andWhere('"member"."role" = :memberRole', { memberRole: filter.role });
    return this.personPage(qb, PERSON_NAME, { sortOrder: 'asc', page: filter.page, limit: filter.limit });
  }

  /** The workspace's members with their user and organization, holding the text in the name or email. */
  private personQuery(workspaceId: string, search?: string): SelectQueryBuilder<WorkspaceMemberModel> {
    const qb = this.repository.createQueryBuilder('member')
      .innerJoin('users', 'user', '"user"."id" = "member"."userId"')
      .leftJoin('organizations', 'organization', '"organization"."id" = "member"."organizationId"')
      .where('"member"."workspaceId" = :workspaceId', { workspaceId });
    if (search) {
      qb.andWhere(`(${PERSON_NAME} ILIKE :personSearch ${LIKE_ESCAPE} OR LOWER("user"."email") ILIKE :personSearch ${LIKE_ESCAPE})`,
        { personSearch: containsPattern(search.toLowerCase()) });
    }
    return qb;
  }

  private async personPage(
    qb: SelectQueryBuilder<WorkspaceMemberModel>,
    sort: string,
    page: { sortOrder: 'asc' | 'desc'; page: number; limit: number },
  ): Promise<PaginatedResult<WorkspacePersonRow>> {
    const total = await qb.getCount();
    qb.addSelect('"user"."firstName"', 'firstName')
      .addSelect('"user"."lastName"', 'lastName')
      .addSelect('"user"."email"', 'email')
      .addSelect('"user"."avatarKey"', 'avatarKey')
      .addSelect('"user"."autoCreated"', 'autoCreated')
      .addSelect('"organization"."name"', 'organizationName')
      .addSelect('"member"."createdAt"', 'joinedAt')
      .orderBy(sort, page.sortOrder === 'asc' ? 'ASC' : 'DESC', 'NULLS LAST')
      // Then by name, and ties keep a stable order, so nobody shows on two pages
      .addOrderBy(PERSON_NAME, 'ASC')
      .addOrderBy('"member"."id"', 'ASC')
      .offset((page.page - 1) * page.limit)
      .limit(page.limit);
    const { entities, raw } = await qb.getRawAndEntities();
    return {
      items: entities.map((model, i) => ({
        member: this.toDomain(model),
        firstName: raw[i]?.firstName ?? '',
        lastName: raw[i]?.lastName ?? '',
        email: raw[i]?.email ?? '',
        avatarKey: raw[i]?.avatarKey ?? null,
        autoCreated: raw[i]?.autoCreated === true,
        organizationName: raw[i]?.organizationName ?? null,
        joinedAt: raw[i]?.joinedAt ? new Date(raw[i].joinedAt) : null,
      })),
      total,
      page: page.page,
      limit: page.limit,
    };
  }

  async create(member: WorkspaceMember): Promise<void> {
    const model = this.toModel(member);
    await this.repository.save(model);
  }

  async findByWorkspaceId(workspaceId: string): Promise<WorkspaceMember[]> {
    const models = await this.repository.findBy({ workspaceId });
    return models.map((m) => this.toDomain(m));
  }

  async findByWorkspaceAndUsers(workspaceId: string, userIds: string[]): Promise<WorkspaceMember[]> {
    if (userIds.length === 0) return [];
    const models = await this.repository.findBy({ workspaceId, userId: In(userIds) });
    return models.map((m) => this.toDomain(m));
  }

  async findByUserId(userId: string): Promise<WorkspaceMember[]> {
    const models = await this.repository
      .createQueryBuilder('member')
      // Workspaces in the bin too: each caller decides whether those count
      .withDeleted()
      .innerJoin('member.workspace', 'workspace')
      .where('member.userId = :userId', { userId })
      .orderBy('workspace.createdAt', 'DESC')
      .addOrderBy('workspace.id', 'DESC')
      .getMany();
    return models.map((m) => this.toDomain(m));
  }

  async findByWorkspaceAndUser(
    workspaceId: string,
    userId: string,
  ): Promise<WorkspaceMember | null> {
    // With whether the workspace is suspended: the one lookup every member request goes through
    const model = await this.repository
      .createQueryBuilder('member')
      .leftJoin('member.workspace', 'workspace')
      .addSelect(['workspace.id', 'workspace.suspendedAt'])
      .where('member.workspaceId = :workspaceId AND member.userId = :userId', { workspaceId, userId })
      .getOne();
    return model ? this.toDomain(model) : null;
  }

  async update(member: WorkspaceMember): Promise<void> {
    const model = this.toModel(member);
    await this.repository.save(model);
  }

  async delete(id: string): Promise<void> {
    await this.repository.delete(id);
  }

  async findByWorkspaceIdOrderByCreatedAt(workspaceId: string): Promise<WorkspaceMember[]> {
    const models = await this.repository.find({
      where: { workspaceId },
      order: { createdAt: 'ASC' },
    });
    return models.map((m) => this.toDomain(m));
  }

  async countByRole(workspaceId: string): Promise<WorkspaceMemberCounts> {
    const rows: { role: WorkspaceRole; count: string }[] = await this.repository.createQueryBuilder('member')
      .select('"member"."role"', 'role')
      .addSelect('COUNT(*)', 'count')
      .where('"member"."workspaceId" = :workspaceId', { workspaceId })
      .groupBy('"member"."role"')
      .getRawMany();
    const counts = Object.fromEntries(Object.values(WorkspaceRole).map((role) => [role, 0])) as WorkspaceMemberCounts;
    for (const row of rows) if (row.role in counts) counts[row.role] = Number(row.count);
    return counts;
  }

  async findStaffOfAccount(accountId: string): Promise<AccountStaffMembership[]> {
    const rows: { userId: string; workspaceId: string; role: WorkspaceRole; memberSuspended: boolean; workspaceSuspended: boolean }[] = await this.repository.createQueryBuilder('member')
      .innerJoin('member.workspace', 'workspace')
      .select('"member"."userId"', 'userId')
      .addSelect('"member"."workspaceId"', 'workspaceId')
      .addSelect('"member"."role"', 'role')
      .addSelect('"member"."suspended"', 'memberSuspended')
      .addSelect('"workspace"."suspendedAt" IS NOT NULL', 'workspaceSuspended')
      .where('"workspace"."accountId" = :accountId', { accountId })
      .andWhere('"workspace"."deletedAt" IS NULL')
      .andWhere('"member"."role" IN (:...roles)', { roles: [...STAFF_ROLES] })
      .getRawMany();
    return rows.map((r) => ({
      userId: r.userId, workspaceId: r.workspaceId, role: r.role,
      memberSuspended: r.memberSuspended === true, workspaceSuspended: r.workspaceSuspended === true,
    }));
  }

  async findActiveStaffByWorkspace(accountId: string): Promise<AccountWorkspaceStaff[]> {
    const rows: { workspaceId: string; workspaceName: string; activeStaff: string }[] = await this.repository.manager
      .createQueryBuilder(WorkspaceModel, 'workspace')
      .leftJoin(WorkspaceMemberModel, 'member',
        '"member"."workspaceId" = "workspace"."id" AND "member"."suspended" = false AND "member"."role" IN (:...roles)', { roles: [...STAFF_ROLES] })
      .select('"workspace"."id"', 'workspaceId')
      .addSelect('"workspace"."name"', 'workspaceName')
      // Only members whose account is active: a deactivated person cannot work anywhere
      .leftJoin(UserModel, 'user', '"user"."id" = "member"."userId" AND "user"."isActive" = true')
      .addSelect('COUNT("user"."id")', 'activeStaff')
      // Deleted ones are left out by the query builder itself (soft delete)
      .where('"workspace"."accountId" = :accountId', { accountId })
      .andWhere('"workspace"."suspendedAt" IS NULL')
      .groupBy('"workspace"."id"')
      .orderBy('"workspace"."createdAt"', 'ASC')
      .addOrderBy('"workspace"."id"', 'ASC')
      .getRawMany();
    return rows.map((r) => ({ workspaceId: r.workspaceId, workspaceName: r.workspaceName, activeStaff: Number(r.activeStaff) }));
  }

  async countActiveStaff(workspaceId: string): Promise<number> {
    return this.repository.createQueryBuilder('member')
      .innerJoin(UserModel, 'user', '"user"."id" = "member"."userId" AND "user"."isActive" = true')
      .where('"member"."workspaceId" = :workspaceId', { workspaceId })
      .andWhere('"member"."suspended" = false')
      .andWhere('"member"."role" IN (:...roles)', { roles: [...STAFF_ROLES] })
      .getCount();
  }

  async countByOrganizationId(organizationId: string): Promise<number> {
    return this.repository.countBy({ organizationId });
  }

  async findByOrganizationId(organizationId: string): Promise<WorkspaceMember[]> {
    const models = await this.repository.findBy({ organizationId });
    return models.map((m) => this.toDomain(m));
  }

  private toDomain(model: WorkspaceMemberModel): WorkspaceMember {
    return new WorkspaceMember({
      id: model.id,
      workspaceId: model.workspaceId,
      userId: model.userId,
      role: model.role as WorkspaceRole,
      organizationId: model.organizationId ?? null,
      emailsDisabled: model.emailsDisabled ?? false,
      emailsDisabledReason: model.emailsDisabledReason ?? null,
      suspended: model.suspended ?? false,
      mutedCustomerNotices: (model.mutedCustomerNotices ?? []) as TicketCustomerNotice[],
      notes: model.notes ?? null,
      joinedAt: model.createdAt ?? null,
      workspaceSuspended: !!model.workspace?.suspendedAt,
    });
  }

  private toModel(member: WorkspaceMember): WorkspaceMemberModel {
    const model = new WorkspaceMemberModel();
    model.id = member.getId();
    model.workspaceId = member.workspaceId;
    model.userId = member.userId;
    model.role = member.role;
    model.organizationId = member.organizationId;
    model.emailsDisabled = member.emailsDisabled;
    model.emailsDisabledReason = member.emailsDisabled ? member.emailsDisabledReason : null;
    model.suspended = member.suspended;
    model.mutedCustomerNotices = member.mutedCustomerNotices;
    model.notes = member.notes;
    return model;
  }
}
