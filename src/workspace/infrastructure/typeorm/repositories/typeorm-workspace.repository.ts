import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, LessThanOrEqual, Not, Repository } from 'typeorm';
import { SortOptions } from '../../../../shared/domain/sort-options';
import { Workspace } from '../../../domain/entities/workspace';
import { WorkspaceListStats, WorkspaceRepository } from '../../../domain/repositories/workspace.repository';
import { WorkspaceModel } from '../models/workspace.model';

@Injectable()
export class TypeOrmWorkspaceRepository implements WorkspaceRepository {
  constructor(
    @InjectRepository(WorkspaceModel)
    private readonly repository: Repository<WorkspaceModel>,
  ) {}

  async create(workspace: Workspace): Promise<void> {
    const model = this.toModel(workspace);
    await this.repository.save(model);
  }

  // A suspended workspace is off like a deleted one: lookups by id, by custom domain and the full
  // list skip it, so everything that reaches a workspace that way (sends, Matrix, API keys, portal
  // links, inbound email) stops. By slug it is still found, for WorkspaceSuspensionGuard to answer
  // "suspended" instead of "not found", and for system administrators.
  async findById(id: string): Promise<Workspace | null> {
    const model = await this.repository.findOneBy({ id, suspendedAt: IsNull() });
    return model ? this.toDomain(model) : null;
  }

  async findByIdIncludingSuspended(id: string): Promise<Workspace | null> {
    const model = await this.repository.findOneBy({ id });
    return model ? this.toDomain(model) : null;
  }

  async findBySlug(slug: string): Promise<Workspace | null> {
    const model = await this.repository.findOneBy({ slug });
    return model ? this.toDomain(model) : null;
  }

  async findByCustomDomain(domain: string): Promise<Workspace[]> {
    // Suspended ones too: their domain keeps working (CORS, certificate, sign-in) to say it is not
    // available, and each caller decides what of the workspace it still shows
    const models = await this.repository.findBy({ customDomain: domain });
    return models.map((m) => this.toDomain(m));
  }

  async findWithVerifiedCustomDomain(): Promise<Workspace[]> {
    const models = await this.repository.findBy({ customDomainVerified: true, customDomain: Not(IsNull()), suspendedAt: IsNull() });
    return models.map((m) => this.toDomain(m));
  }

  private static readonly VALID_SORT_FIELDS: Record<string, { col: string; lower: boolean }> = {
    name: { col: 'workspace.name', lower: true },
    slug: { col: 'workspace.slug', lower: true },
    description: { col: 'workspace.description', lower: true },
    ownerName: { col: 'owner.firstName', lower: true },
    createdAt: { col: 'workspace.createdAt', lower: false },
  };

  async findAll(sort?: SortOptions, includeSuspended = false): Promise<Workspace[]> {
    const qb = this.repository.createQueryBuilder('workspace');
    if (!includeSuspended) qb.where('workspace.suspendedAt IS NULL');

    if (sort?.sortBy === 'ownerName') {
      qb.leftJoin('accounts', 'account', 'account.id = workspace.accountId')
        .leftJoin('users', 'owner', 'owner.id = account.ownerId');
    }

    const field = TypeOrmWorkspaceRepository.VALID_SORT_FIELDS[sort?.sortBy ?? '']
      ?? { col: 'workspace.createdAt', lower: false };
    const sortOrder = sort?.sortOrder === 'ASC' ? 'ASC' : 'DESC';
    const expr = field.lower ? `LOWER(${field.col})` : field.col;
    qb.orderBy(expr, sortOrder);
    const models = await qb.getMany();
    return models.map((m) => this.toDomain(m));
  }

  async findListStats(ids: string[]): Promise<Map<string, WorkspaceListStats>> {
    const stats = new Map<string, WorkspaceListStats>();
    if (ids.length === 0) return stats;
    // One query for the whole list; tickets are another module's table, read here only to count them
    const rows: { id: string; createdAt: Date; members: string; tickets: string }[] = await this.repository.query(
      `SELECT w."id", w."createdAt",
         (SELECT COUNT(*) FROM "workspace_members" m WHERE m."workspaceId" = w."id") AS "members",
         (SELECT COUNT(*) FROM "tickets" t WHERE t."workspaceId" = w."id" AND t."deletedAt" IS NULL) AS "tickets"
       FROM "workspaces" w WHERE w."id" = ANY($1)`,
      [ids],
    );
    for (const row of rows) {
      stats.set(row.id, { memberCount: Number(row.members), ticketCount: Number(row.tickets), createdAt: row.createdAt ?? null });
    }
    return stats;
  }

  async update(workspace: Workspace): Promise<void> {
    const model = this.toModel(workspace);
    await this.repository.save(model);
  }

  async delete(id: string): Promise<void> {
    await this.repository.delete(id);
  }

  async existsBySlug(slug: string): Promise<boolean> {
    // The unique index covers deleted rows too, so a deleted workspace keeps its slug until purged
    return await this.repository.exists({ where: { slug }, withDeleted: true });
  }

  async softDelete(id: string, deletedById: string, purgeAt: Date): Promise<void> {
    await this.repository.update({ id }, { deletedById, purgeAt, purgeReminderSentAt: null });
    await this.repository.softDelete({ id });
  }

  async suspend(id: string, by: { userId: string; reason: string; withOwner: boolean; at: Date }): Promise<void> {
    await this.repository.update({ id }, { suspendedAt: by.at, suspendedById: by.userId, suspendedReason: by.reason, suspendedWithOwner: by.withOwner });
  }

  async reactivate(id: string, at: Date): Promise<void> {
    const model = await this.repository.findOneBy({ id });
    if (!model?.suspendedAt) return;
    await this.repository.update({ id }, {
      suspendedAt: null, suspendedById: null, suspendedReason: null, suspendedWithOwner: false,
      lastSuspensionStartedAt: model.suspendedAt, lastSuspensionEndedAt: at,
    });
  }

  async findSuspendedIds(): Promise<string[]> {
    const models = await this.repository.find({ select: { id: true }, where: { suspendedAt: Not(IsNull()) } });
    return models.map((m) => m.id);
  }

  async restore(id: string): Promise<void> {
    await this.repository.restore({ id });
    await this.repository.update({ id }, { deletedById: null, purgeAt: null, purgeReminderSentAt: null });
  }

  async findDeletedById(id: string): Promise<Workspace | null> {
    const model = await this.repository.findOne({ where: { id, deletedAt: Not(IsNull()) }, withDeleted: true });
    return model ? this.toDomain(model) : null;
  }

  async findDeleted(accountId?: string): Promise<Workspace[]> {
    const models = await this.repository.find({
      where: { deletedAt: Not(IsNull()), ...(accountId ? { accountId } : {}) },
      withDeleted: true,
      order: { purgeAt: 'ASC' },
    });
    return models.map((m) => this.toDomain(m));
  }

  async findDueForPurge(now: Date): Promise<Workspace[]> {
    const models = await this.repository.find({
      where: { deletedAt: Not(IsNull()), purgeAt: LessThanOrEqual(now) },
      withDeleted: true,
    });
    return models.map((m) => this.toDomain(m));
  }

  async findDueForPurgeReminder(before: Date): Promise<Workspace[]> {
    const models = await this.repository.find({
      where: { deletedAt: Not(IsNull()), purgeAt: LessThanOrEqual(before), purgeReminderSentAt: IsNull() },
      withDeleted: true,
    });
    return models.map((m) => this.toDomain(m));
  }

  async markPurgeReminderSent(id: string, at: Date): Promise<void> {
    await this.repository.update({ id }, { purgeReminderSentAt: at });
  }

  async countByAccountId(accountId: string): Promise<number> {
    return this.repository.count({ where: { accountId } });
  }

  async findByAccountIdOrderByCreatedAt(accountId: string): Promise<Workspace[]> {
    const models = await this.repository.find({
      where: { accountId },
      order: { createdAt: 'ASC' },
    });
    return models.map((m) => this.toDomain(m));
  }

  private toDomain(model: WorkspaceModel): Workspace {
    return new Workspace({
      id: model.id,
      name: model.name,
      slug: model.slug,
      description: model.description,
      accountId: model.accountId,
      palette: (model.metadata as any)?.palette ?? null,
      defaultLanguage: (model.metadata as any)?.defaultLanguage ?? null,
      defaultLanguageChosen: model.defaultLanguageChosen ?? false,
      slaPolicy: model.slaPolicy as any ?? null,
      portalEnabled: model.portalEnabled ?? true,
      publicKbEnabled: model.publicKbEnabled ?? true,
      customDomain: model.customDomain ?? null,
      customDomainVerified: model.customDomainVerified ?? false,
      domainVerificationToken: model.domainVerificationToken ?? null,
      customDomainCheckFailures: model.customDomainCheckFailures ?? 0,
      customDomainFailingSince: model.customDomainFailingSince ?? null,
      appName: model.appName ?? null,
      appSubtitle: model.appSubtitle ?? null,
      logo: model.logo ?? null,
      icon: model.icon ?? null,
      avatarStyle: model.avatarStyle ?? null,
      ticketOpenMode: model.ticketOpenMode ?? null,
      reopenWindowDays: model.reopenWindowDays,
      deletedAt: model.deletedAt ?? null,
      deletedById: model.deletedById ?? null,
      purgeAt: model.purgeAt ?? null,
      purgeReminderSentAt: model.purgeReminderSentAt ?? null,
      suspendedAt: model.suspendedAt ?? null,
      suspendedById: model.suspendedById ?? null,
      suspendedReason: model.suspendedReason ?? null,
      suspendedWithOwner: model.suspendedWithOwner ?? false,
      lastSuspensionStartedAt: model.lastSuspensionStartedAt ?? null,
      lastSuspensionEndedAt: model.lastSuspensionEndedAt ?? null,
    });
  }

  private toModel(workspace: Workspace): WorkspaceModel {
    const model = new WorkspaceModel();
    model.id = workspace.getId();
    model.name = workspace.name;
    model.slug = workspace.slug;
    model.description = workspace.description;
    model.accountId = workspace.accountId;
    model.metadata = { palette: workspace.palette, defaultLanguage: workspace.defaultLanguage };
    model.defaultLanguageChosen = workspace.defaultLanguageChosen;
    model.slaPolicy = workspace.slaPolicy as any;
    model.portalEnabled = workspace.portalEnabled;
    model.publicKbEnabled = workspace.publicKbEnabled;
    model.customDomain = workspace.customDomain;
    model.customDomainVerified = workspace.customDomainVerified;
    model.domainVerificationToken = workspace.domainVerificationToken;
    model.customDomainCheckFailures = workspace.customDomainCheckFailures;
    model.customDomainFailingSince = workspace.customDomainFailingSince;
    model.appName = workspace.appName;
    model.appSubtitle = workspace.appSubtitle;
    model.logo = workspace.logo;
    model.icon = workspace.icon;
    model.avatarStyle = workspace.avatarStyle;
    model.ticketOpenMode = workspace.ticketOpenMode;
    model.reopenWindowDays = workspace.reopenWindowDays;
    return model;
  }
}
