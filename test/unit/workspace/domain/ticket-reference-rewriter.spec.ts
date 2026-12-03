import { SqlTicketReferenceRewriter } from '../../../../src/workspace/infrastructure/typeorm/ticket-reference-rewriter.sql';
import { TicketReferenceFormat, TicketReferenceStyle } from '../../../../src/ticket/domain/ticket-reference';

const format: TicketReferenceFormat = { style: TicketReferenceStyle.SEQUENTIAL, prefix: 'TK', secret: null, includeOrganization: true };

/**
 * The tickets as the join gives them: the organization's reference, or null when the ticket has
 * none or its organization was deleted (the join leaves deleted organizations out).
 */
const rows = [
  { id: 't-1', ticketNumber: 1, reference: 'TK-000001', organizationReference: 'AVM' },
  { id: 't-2', ticketNumber: 2, reference: 'TK-000002', organizationReference: null },
  { id: 't-3', ticketNumber: 3, reference: 'TK-AVM-000003', organizationReference: 'AVM' },
];

function dataSource() {
  const queries: { sql: string; params: unknown[] }[] = [];
  const query = async (sql: string, params: unknown[] = []) => {
    queries.push({ sql, params });
    return /SELECT t\.id/.test(sql) ? rows : [];
  };
  return { queries, source: { query, transaction: async (work: (manager: unknown) => unknown) => work({ query }) } as any };
}

describe('SqlTicketReferenceRewriter with the organization in the format', () => {
  it('reads the reference of each ticket\'s organization, leaving deleted organizations out', async () => {
    const { queries, source } = dataSource();
    await new SqlTicketReferenceRewriter(source).countDiffering('ws-1', format);
    expect(queries[0].sql).toMatch(/LEFT JOIN organizations o ON o\.id = t\."organizationId" AND o\."deletedAt" IS NULL/);
  });

  it('counts the tickets whose reference is not the one their organization gives them now', async () => {
    const { source } = dataSource();
    expect(await new SqlTicketReferenceRewriter(source).countDiffering('ws-1', format)).toBe(1);
  });

  it('gives each ticket its organization form, and the plain one without an organization reference', async () => {
    const { queries, source } = dataSource();
    expect(await new SqlTicketReferenceRewriter(source).rewriteAll('ws-1', format)).toBe(3);
    const update = queries.find((q) => /SET reference = v\.reference/.test(q.sql))!;
    expect(update.params).toEqual([['t-1', 't-2', 't-3'], ['TK-AVM-000001', 'TK-000002', 'TK-AVM-000003']]);
  });
});
