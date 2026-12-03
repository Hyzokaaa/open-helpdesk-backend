import { DataSource } from 'typeorm';
import { queryTicketsByStatus } from '../../../src/report/application/queries/tickets-by-status';

describe('Tickets by status, for the report charts', () => {
  it('gives a slice per workspace status, with its name, translations and colour', async () => {
    let sql = '';
    const dataSource = {
      query: async (q: string) => {
        sql = q;
        return [
          { statusId: 's-1', status: 'open', name: 'Abiertón', translations: {}, color: 'blue', count: '19' },
          { statusId: 's-2', status: 'waiting', name: 'Waiting on customer', translations: { en: 'Waiting on customer', es: 'Esperando al cliente' }, color: 'purple', count: '2' },
          // A ticket whose status is gone still counts, under its behaviour
          { statusId: 's-3', status: 'resolved', name: null, translations: null, color: null, count: '1' },
        ];
      },
    } as unknown as DataSource;

    const rows = await queryTicketsByStatus(dataSource, 't."workspaceId" = $1', ['ws-1']);

    expect(sql).toMatch(/GROUP BY t."statusId"/);
    expect(rows).toEqual([
      { statusId: 's-1', status: 'open', name: 'Abiertón', translations: {}, color: 'blue', count: 19 },
      { statusId: 's-2', status: 'waiting', name: 'Waiting on customer', translations: { en: 'Waiting on customer', es: 'Esperando al cliente' }, color: 'purple', count: 2 },
      { statusId: 's-3', status: 'resolved', name: 'resolved', translations: {}, color: 'gray', count: 1 },
    ]);
  });
});
