import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { Notification } from '../../../domain/entities/notification';
import { NotificationRepository } from '../../../domain/repositories/notification.repository';
import { NotificationCursor } from '../../../domain/notification-cursor';
import { NotificationModel } from '../models/notification.model';

@Injectable()
export class TypeOrmNotificationRepository implements NotificationRepository {
  constructor(
    @InjectRepository(NotificationModel)
    private readonly repository: Repository<NotificationModel>,
  ) {}

  async create(notification: Notification): Promise<void> {
    const model = this.toModel(notification);
    await this.repository.save(model);
  }

  async findByUserId(
    userId: string,
    options: { unreadOnly: boolean; before?: NotificationCursor | null; limit: number; workspaceSlugs?: string[] | null },
  ): Promise<Notification[]> {
    // The workspace's slug now, not the one it had when the notification was made
    const query = this.repository.createQueryBuilder('n')
      .leftJoin('n.workspace', 'w')
      .addSelect('w.slug', 'currentSlug')
      .where('n.userId = :userId', { userId })
      .orderBy('n.createdAt', 'DESC')
      .addOrderBy('n.id', 'DESC')
      .limit(options.limit);
    if (options.unreadOnly) query.andWhere('n.isRead = false');
    this.onlyWorkspaces(query, options.workspaceSlugs);
    if (options.before) {
      // Older than the last one shown; the same moment goes by id, in the same order as the list
      query.andWhere('(n.createdAt < :at OR (n.createdAt = :at AND n.id < :id))', { at: options.before.createdAt, id: options.before.id });
    }
    const { entities, raw } = await query.getRawAndEntities();
    return entities.map((m, i) => this.toDomain(m, raw[i]?.currentSlug ?? null));
  }

  async countUnread(userId: string, workspaceSlugs?: string[] | null): Promise<number> {
    const query = this.repository.createQueryBuilder('n')
      .leftJoin('n.workspace', 'w')
      .where('n.userId = :userId AND n.isRead = false', { userId });
    this.onlyWorkspaces(query, workspaceSlugs);
    return query.getCount();
  }

  /** On a custom domain: its workspaces' notifications, found by their slug now, and those about no workspace. */
  private onlyWorkspaces(query: SelectQueryBuilder<NotificationModel>, workspaceSlugs?: string[] | null): void {
    if (!workspaceSlugs) return;
    if (workspaceSlugs.length === 0) query.andWhere('n.workspaceId IS NULL');
    else query.andWhere('(n.workspaceId IS NULL OR w.slug IN (:...slugs))', { slugs: workspaceSlugs });
  }

  async markAsRead(id: string, userId: string): Promise<void> {
    await this.repository.update({ id, userId }, { isRead: true });
  }

  async markAsUnread(id: string, userId: string): Promise<void> {
    await this.repository.update({ id, userId }, { isRead: false });
  }

  async markAllAsRead(userId: string, workspaceSlugs?: string[] | null): Promise<void> {
    const update = this.repository.createQueryBuilder()
      .update(NotificationModel)
      .set({ isRead: true })
      .where('"userId" = :userId AND "isRead" = false', { userId });
    if (workspaceSlugs) {
      // Only the custom domain's ones: the other helpdesks' stay unread
      update.andWhere(workspaceSlugs.length === 0
        ? '"workspaceId" IS NULL'
        : '("workspaceId" IS NULL OR "workspaceId" IN (SELECT id FROM workspaces WHERE slug IN (:...slugs)))', { slugs: workspaceSlugs });
    }
    await update.execute();
  }

  private toDomain(model: NotificationModel, currentSlug: string | null = null): Notification {
    return new Notification({
      id: model.id,
      userId: model.userId,
      type: model.type,
      title: model.title,
      ticketId: model.ticketId,
      workspaceSlug: currentSlug ?? model.workspaceSlug,
      workspaceId: model.workspaceId,
      link: model.link,
      isRead: model.isRead,
      createdAt: model.createdAt,
    });
  }

  private toModel(notification: Notification): NotificationModel {
    const model = new NotificationModel();
    model.id = notification.getId();
    model.userId = notification.userId;
    model.type = notification.type;
    model.title = notification.title;
    model.ticketId = notification.ticketId;
    model.workspaceSlug = notification.workspaceSlug;
    model.workspaceId = notification.workspaceId;
    model.link = notification.link;
    model.isRead = notification.isRead;
    return model;
  }
}
