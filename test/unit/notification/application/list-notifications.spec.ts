import { ListNotificationsQuery, NOTIFICATIONS_PAGE_SIZE } from '../../../../src/notification/application/queries/list-notifications.query';
import { Notification } from '../../../../src/notification/domain/entities/notification';
import { NoticeCatalog } from '../../../../src/notification/domain/notice-catalog';
import { decodeNotificationCursor } from '../../../../src/notification/domain/notification-cursor';
import { MockNotificationRepository } from '../../../mocks/mock-notification.repository';

const id = (n: number) => `01N${String(n).padStart(23, '0')}`;

describe('ListNotificationsQuery pages', () => {
  let repository: MockNotificationRepository;
  let query: ListNotificationsQuery;

  beforeEach(async () => {
    repository = new MockNotificationRepository();
    query = new ListNotificationsQuery(repository, new NoticeCatalog([]));
    // 120 notifications, one a minute, plus two that share the moment of the 50th newest
    const start = Date.UTC(2026, 11, 2, 12, 0, 0);
    for (let i = 0; i < 120; i++) {
      await repository.create(new Notification({ id: id(i), userId: 'u1', type: 'ticket-created', title: `#${i}`, ticketId: null, workspaceSlug: 'ws', isRead: i % 3 !== 0, createdAt: new Date(start + i * 60_000) }));
    }
    await repository.create(new Notification({ id: id(500), userId: 'u2', type: 'ticket-created', title: 'someone else', ticketId: null, workspaceSlug: 'ws', isRead: false, createdAt: new Date(start) }));
  });

  it('brings a page of the newest and a cursor to the older ones, until there are none', async () => {
    const seen: string[] = [];
    let before: string | null = null;
    let pages = 0;
    do {
      const page = await query.execute({ userId: 'u1', unreadOnly: false, before });
      seen.push(...page.notifications.map((n) => n.title));
      before = page.nextCursor;
      pages++;
    } while (before);

    expect(pages).toBe(3);
    expect(seen).toHaveLength(120);
    expect(new Set(seen).size).toBe(120);
    expect(seen[0]).toBe('#119');
    expect(seen[NOTIFICATIONS_PAGE_SIZE]).toBe('#69');
  });

  it('tells notifications of the same moment apart, never skipping or repeating one', async () => {
    const at = new Date(Date.UTC(2026, 11, 3, 9, 0, 0));
    for (let i = 0; i < NOTIFICATIONS_PAGE_SIZE + 5; i++) {
      await repository.create(new Notification({ id: id(1000 + i), userId: 'u3', type: 'ticket-created', title: `same ${i}`, ticketId: null, workspaceSlug: 'ws', isRead: false, createdAt: at }));
    }
    const first = await query.execute({ userId: 'u3', unreadOnly: false });
    const second = await query.execute({ userId: 'u3', unreadOnly: false, before: first.nextCursor });
    const titles = [...first.notifications, ...second.notifications].map((n) => n.title);
    expect(new Set(titles).size).toBe(NOTIFICATIONS_PAGE_SIZE + 5);
    expect(second.nextCursor).toBeNull();
  });

  it('pages the unread ones alone, and keeps the unread count of all of them', async () => {
    const page = await query.execute({ userId: 'u1', unreadOnly: true });
    expect(page.notifications.every((n) => !n.isRead)).toBe(true);
    expect(page.unreadCount).toBe(40);
    expect(page.nextCursor).toBeNull();
  });

  it('reads a cursor it did not make as the first page', async () => {
    const page = await query.execute({ userId: 'u1', unreadOnly: false, before: 'not a cursor' });
    expect(page.notifications[0].title).toBe('#119');
    expect(decodeNotificationCursor("2026-12-02T12:00:00.000Z|abc'; DROP")).toBeNull();
  });
});

describe('Notification read state', () => {
  it('marks one as unread again, only for its owner, and the unread count follows', async () => {
    const repository = new MockNotificationRepository();
    const query = new ListNotificationsQuery(repository, new NoticeCatalog([]));
    await repository.create(new Notification({ id: id(1), userId: 'u1', type: 'ticket-created', title: 'one', ticketId: null, workspaceSlug: 'ws', isRead: true, createdAt: new Date() }));

    await repository.markAsUnread(id(1), 'someone-else');
    expect((await query.execute({ userId: 'u1', unreadOnly: false })).unreadCount).toBe(0);

    await repository.markAsUnread(id(1), 'u1');
    expect((await query.execute({ userId: 'u1', unreadOnly: false })).unreadCount).toBe(1);

    await repository.markAsRead(id(1), 'u1');
    expect((await query.execute({ userId: 'u1', unreadOnly: false })).unreadCount).toBe(0);
  });
});
