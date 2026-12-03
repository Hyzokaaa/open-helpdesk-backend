import { Notification } from '../entities/notification';
import { NotificationCursor } from '../notification-cursor';

export interface NotificationRepository {
  create(notification: Notification): Promise<void>;
  /** Newest first, at most `limit`; with `before`, only those older than that point. */
  /**
   * Newest first, at most `limit`; with `before`, only those older than that point. With
   * `workspaceSlugs` (a custom domain), only those of the workspaces that have those slugs now,
   * and those about no workspace. Each one comes with its workspace's current slug.
   */
  findByUserId(userId: string, options: { unreadOnly: boolean; before?: NotificationCursor | null; limit: number; workspaceSlugs?: string[] | null }): Promise<Notification[]>;
  countUnread(userId: string, workspaceSlugs?: string[] | null): Promise<number>;
  markAsRead(id: string, userId: string): Promise<void>;
  /** Back to pending, as a reminder; only the person's own notification. */
  markAsUnread(id: string, userId: string): Promise<void>;
  markAllAsRead(userId: string, workspaceSlugs?: string[] | null): Promise<void>;
}
