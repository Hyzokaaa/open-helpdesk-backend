import { Notification } from '../../src/notification/domain/entities/notification';
import { NotificationRepository } from '../../src/notification/domain/repositories/notification.repository';
import { NotificationCursor } from '../../src/notification/domain/notification-cursor';

/**
 * In memory, newest first and by id within the same moment, as the database orders them. The
 * workspaces' slugs now are given by id, as the join with the workspaces gives them.
 */
export class MockNotificationRepository implements NotificationRepository {
  private notifications: Notification[] = [];
  constructor(public slugs: Record<string, string> = {}) {}

  private inScope(n: Notification, workspaceSlugs?: string[] | null): boolean {
    if (!workspaceSlugs) return true;
    if (!n.workspaceId) return true;
    return workspaceSlugs.includes(this.slugs[n.workspaceId]);
  }

  private withCurrentSlug(n: Notification): Notification {
    const slug = n.workspaceId ? this.slugs[n.workspaceId] : undefined;
    return slug ? new Notification({ ...n, id: n.getId(), workspaceSlug: slug }) : n;
  }

  async create(notification: Notification): Promise<void> {
    this.notifications.push(notification);
  }

  async findByUserId(userId: string, options: { unreadOnly: boolean; before?: NotificationCursor | null; limit: number; workspaceSlugs?: string[] | null }): Promise<Notification[]> {
    const time = (n: Notification) => n.createdAt?.getTime() ?? 0;
    return this.notifications
      .filter((n) => n.userId === userId && (!options.unreadOnly || !n.isRead) && this.inScope(n, options.workspaceSlugs))
      .filter((n) => !options.before
        || time(n) < options.before.createdAt.getTime()
        || (time(n) === options.before.createdAt.getTime() && n.getId() < options.before.id))
      .sort((a, b) => time(b) - time(a) || (a.getId() < b.getId() ? 1 : -1))
      .slice(0, options.limit)
      .map((n) => this.withCurrentSlug(n));
  }

  async countUnread(userId: string, workspaceSlugs?: string[] | null): Promise<number> {
    return this.notifications.filter((n) => n.userId === userId && !n.isRead && this.inScope(n, workspaceSlugs)).length;
  }

  async markAsRead(id: string, userId: string): Promise<void> {
    this.notifications.filter((n) => n.getId() === id && n.userId === userId).forEach((n) => { n.isRead = true; });
  }

  async markAsUnread(id: string, userId: string): Promise<void> {
    this.notifications.filter((n) => n.getId() === id && n.userId === userId).forEach((n) => { n.isRead = false; });
  }

  async markAllAsRead(userId: string, workspaceSlugs?: string[] | null): Promise<void> {
    this.notifications.filter((n) => n.userId === userId && this.inScope(n, workspaceSlugs)).forEach((n) => { n.isRead = true; });
  }
}
