import { TicketLastActivitySubscriber } from '../../../../src/ticket/infrastructure/typeorm/subscribers/ticket-last-activity.subscriber';

function setup() {
  const queries: { sql: string; params: unknown[] }[] = [];
  const dataSource = { subscribers: [] as unknown[] };
  const subscriber = new TicketLastActivitySubscriber(dataSource as never);
  const insert = (entity: Record<string, unknown>) =>
    subscriber.afterInsert({
      entity,
      manager: { query: async (sql: string, params: unknown[]) => { queries.push({ sql, params }); } },
    } as never);
  return { dataSource, subscriber, insert, queries };
}

describe('TicketLastActivitySubscriber', () => {
  const at = new Date('2026-12-09T14:00:00Z');

  it('registers itself with the data source', () => {
    const { dataSource, subscriber } = setup();
    expect(dataSource.subscribers).toContain(subscriber);
  });

  it('moves the ticket forward to the moment a person acted on it, never back, leaving updatedAt alone', async () => {
    const { insert, queries } = setup();
    await insert({ entityType: 'ticket', entityId: 't1', userId: 'u1', createdAt: at });
    expect(queries).toHaveLength(1);
    expect(queries[0].params).toEqual([at, 't1']);
    expect(queries[0].sql).toContain('"lastActivityAt" < $1');
    expect(queries[0].sql).not.toContain('updatedAt');
  });

  it('ignores what nobody did by hand and what is not a ticket', async () => {
    const { insert, queries } = setup();
    await insert({ entityType: 'ticket', entityId: 't1', userId: null, createdAt: at });
    await insert({ entityType: 'workspace', entityId: 'w1', userId: 'u1', createdAt: at });
    expect(queries).toHaveLength(0);
  });
});
