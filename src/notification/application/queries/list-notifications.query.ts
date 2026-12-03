import { Query } from '../../../shared/domain/query';
import { NotificationRepository } from '../../domain/repositories/notification.repository';
import { NoticeCatalog } from '../../domain/notice-catalog';
import { NoticeText } from '../../domain/notice-kind';
import { decodeNotificationCursor, encodeNotificationCursor } from '../../domain/notification-cursor';

/** How many notifications a page brings. */
export const NOTIFICATIONS_PAGE_SIZE = 50;

interface Props {
  userId: string;
  unreadOnly: boolean;
  /** Where the previous page ended, as the last response gave it; none for the newest. */
  before?: string | null;
  /** On a custom domain, its workspaces' slugs: only their notifications (and those about no workspace). */
  workspaceSlugs?: string[] | null;
}

export interface NotificationListItem {
  id: string;
  type: string;
  title: string;
  ticketId: string | null;
  workspaceSlug: string;
  /** Where it takes you, for a notice that is not about a ticket. */
  link: string | null;
  /** The name of a catalogued kind (an extension's too), which the client cannot know. */
  label: NoticeText | null;
  isRead: boolean;
  createdAt: Date | undefined;
}

export interface ListNotificationsResponse {
  unreadCount: number;
  notifications: NotificationListItem[];
  /** Passed back as `before` to load the older ones; null when there are no more. */
  nextCursor: string | null;
}

export class ListNotificationsQuery implements Query<Props, ListNotificationsResponse> {
  constructor(
    private readonly repository: NotificationRepository,
    private readonly catalog: NoticeCatalog,
  ) {}

  async execute(props: Props): Promise<ListNotificationsResponse> {
    // One more than a page, to know whether older ones are left
    const [found, unreadCount] = await Promise.all([
      this.repository.findByUserId(props.userId, {
        unreadOnly: props.unreadOnly,
        before: decodeNotificationCursor(props.before),
        limit: NOTIFICATIONS_PAGE_SIZE + 1,
        workspaceSlugs: props.workspaceSlugs,
      }),
      this.repository.countUnread(props.userId, props.workspaceSlugs),
    ]);
    const notifications = found.slice(0, NOTIFICATIONS_PAGE_SIZE);
    const last = notifications[notifications.length - 1];

    return {
      unreadCount,
      nextCursor: found.length > NOTIFICATIONS_PAGE_SIZE && last?.createdAt
        ? encodeNotificationCursor({ createdAt: last.createdAt, id: last.getId() })
        : null,
      notifications: notifications.map((n) => ({
        id: n.getId(),
        type: n.type,
        title: n.title,
        ticketId: n.ticketId,
        workspaceSlug: n.workspaceSlug,
        link: n.link,
        label: this.catalog.get(n.type)?.label ?? null,
        isRead: n.isRead,
        createdAt: n.createdAt,
      })),
    };
  }
}
