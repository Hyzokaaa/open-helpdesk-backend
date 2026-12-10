import { SaveTableLayout } from '../../../src/table-layout/domain/services/table-layout-save';
import { ResetTableLayout } from '../../../src/table-layout/domain/services/table-layout-reset';
import { FindTableLayouts } from '../../../src/table-layout/domain/services/table-layouts-find';
import { MAX_LAYOUTS_PER_USER } from '../../../src/table-layout/domain/table-layout-rules';
import { TableLayout } from '../../../src/table-layout/domain/entities/table-layout';
import { DomainValidationError } from '../../../src/shared/domain/errors';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';
import { MockTableLayoutRepository } from '../../mocks/mock-table-layout.repository';

describe('Table layouts', () => {
  let repository: MockTableLayoutRepository;
  let save: SaveTableLayout;

  beforeEach(() => {
    repository = new MockTableLayoutRepository();
    save = new SaveTableLayout(new FakeIdGenerator(), repository);
  });

  it('keeps one layout per person and table, replacing it on the next save', async () => {
    await save.execute({ userId: 'u1', tableKey: 'tickets', order: ['subject', 'status'], widths: { subject: 320 }, hidden: ['tags'] });
    await save.execute({ userId: 'u1', tableKey: 'tickets', order: ['status', 'subject'] });
    await save.execute({ userId: 'u2', tableKey: 'tickets', hidden: ['status'] });

    const mine = await new FindTableLayouts(repository).execute('u1');
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ tableKey: 'tickets', order: ['status', 'subject'], widths: {}, hidden: [] });
    expect(await repository.countByUser('u2')).toBe(1);
  });

  it('keeps widths within range, rounded, and drops repeated column keys', async () => {
    const layout = await save.execute({ userId: 'u1', tableKey: 'workspace.members', order: ['a', 'b', 'a'], widths: { a: 3, b: 99999, c: 120.6 }, hidden: ['x', 'x'] });
    expect(layout.order).toEqual(['a', 'b']);
    expect(layout.hidden).toEqual(['x']);
    expect(layout.widths).toEqual({ a: 48, b: 2000, c: 121 });
  });

  it.each([
    ['an unknown-looking table key', { tableKey: 'Tickets; drop' }],
    ['a table key that is too long', { tableKey: `t${'a'.repeat(80)}` }],
    ['a column key with spaces', { order: ['bad key'] }],
    ['a width that is not a number', { widths: { a: '120' } }],
    ['widths as a list', { widths: [120] }],
    ['too many columns', { hidden: Array.from({ length: 61 }, (_, i) => `c${i}`) }],
  ])('refuses %s', async (_, change) => {
    await expect(save.execute({ userId: 'u1', tableKey: 'tickets', ...change } as never)).rejects.toThrow(DomainValidationError);
    expect(repository.layouts).toHaveLength(0);
  });

  it('stops at the limit of layouts per person, but still changes the existing ones', async () => {
    for (let i = 0; i < MAX_LAYOUTS_PER_USER; i++) {
      repository.layouts.push(new TableLayout({ id: `l${i}`, userId: 'u1', tableKey: `table-${i}`, order: [], widths: {}, hidden: [] }));
    }
    await expect(save.execute({ userId: 'u1', tableKey: 'one-more', order: ['a'] })).rejects.toThrow(DomainValidationError);
    await expect(save.execute({ userId: 'u1', tableKey: 'table-3', order: ['a'] })).resolves.toMatchObject({ order: ['a'] });
  });

  it('forgets a table\'s layout on reset, only for that person', async () => {
    await save.execute({ userId: 'u1', tableKey: 'tickets', order: ['a'] });
    await save.execute({ userId: 'u2', tableKey: 'tickets', order: ['a'] });
    await new ResetTableLayout(repository).execute({ userId: 'u1', tableKey: 'tickets' });
    expect(await repository.find('u1', 'tickets')).toBeNull();
    expect(await repository.find('u2', 'tickets')).not.toBeNull();
  });
});
