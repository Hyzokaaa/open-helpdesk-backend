import { ListNotificationsQuery } from '../../../../src/notification/application/queries/list-notifications.query';
import { Notification } from '../../../../src/notification/domain/entities/notification';
import { NoticeCatalog } from '../../../../src/notification/domain/notice-catalog';
import { workspaceSlugsOf } from '../../../../src/notification/domain/notification-scope';
import { MockNotificationRepository } from '../../../mocks/mock-notification.repository';

const make = (id: string, workspaceId: string | null, slug: string, isRead = false) => new Notification({
  id, userId: 'u1', type: 'ticket-created', title: id, ticketId: null, workspaceSlug: slug, workspaceId, isRead, createdAt: new Date(Date.UTC(2026, 11, 2, 12, Number(id.slice(-1)))),
});

describe('notifications on a custom domain', () => {
  let repository: MockNotificationRepository;
  let query: ListNotificationsQuery;

  beforeEach(async () => {
    repository = new MockNotificationRepository({ 'ws-acme': 'acme', 'ws-beta': 'beta' });
    query = new ListNotificationsQuery(repository, new NoticeCatalog([]));
    await repository.create(make('n1', 'ws-acme', 'acme'));
    await repository.create(make('n2', 'ws-beta', 'beta'));
    await repository.create(make('n3', null, ''));
    await repository.create(make('n4', 'ws-acme', 'acme', true));
  });

  it('shows every workspace on the central domain', async () => {
    const page = await query.execute({ userId: 'u1', unreadOnly: false });
    expect(page.notifications.map((n) => n.id).sort()).toEqual(['n1', 'n2', 'n3', 'n4']);
    expect(page.unreadCount).toBe(3);
  });

  it("shows only the domain's workspace, and those about no workspace, with their own unread count", async () => {
    const page = await query.execute({ userId: 'u1', unreadOnly: false, workspaceSlugs: ['acme'] });
    expect(page.notifications.map((n) => n.id).sort()).toEqual(['n1', 'n3', 'n4']);
    expect(page.unreadCount).toBe(2);
  });

  it('keeps a workspace\'s notifications, and gives their links its new slug, after it changes it', async () => {
    repository.slugs['ws-acme'] = 'acme-support';
    const page = await query.execute({ userId: 'u1', unreadOnly: false, workspaceSlugs: ['acme-support'] });
    expect(page.notifications.filter((n) => n.id === 'n1' || n.id === 'n4').map((n) => n.workspaceSlug)).toEqual(['acme-support', 'acme-support']);
    expect((await query.execute({ userId: 'u1', unreadOnly: false, workspaceSlugs: ['acme'] })).notifications.map((n) => n.id)).toEqual(['n3']);
  });

  it("marks as read only the domain's ones, leaving the other helpdesks' unread", async () => {
    await repository.markAllAsRead('u1', ['acme']);
    const all = await query.execute({ userId: 'u1', unreadOnly: true });
    expect(all.notifications.map((n) => n.id)).toEqual(['n2']);
  });
});

describe('workspaceSlugsOf', () => {
  it('reads no parameter as every workspace', () => {
    expect(workspaceSlugsOf(undefined)).toBeNull();
    expect(workspaceSlugsOf(null)).toBeNull();
  });

  it('reads a list of slugs, dropping repeats and anything that is not a slug', () => {
    expect(workspaceSlugsOf('acme, Beta,acme')).toEqual(['acme', 'beta']);
    expect(workspaceSlugsOf(['acme', 'beta'])).toEqual(['acme', 'beta']);
    expect(workspaceSlugsOf("acme,x' OR 1=1,")).toEqual(['acme']);
  });

  it('never widens what is shown: a value with no valid slug asks for none', () => {
    expect(workspaceSlugsOf('')).toEqual([]);
    expect(workspaceSlugsOf('!!')).toEqual([]);
  });

  it('caps how many workspaces one request names', () => {
    expect(workspaceSlugsOf(Array.from({ length: 30 }, (_, i) => `ws${i}`).join(','))).toHaveLength(20);
  });
});
