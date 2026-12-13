import { SeederService } from '../../../src/shared/infrastructure/seeder.service';
import { firstAdminCredentialsProblem } from '../../../src/user/domain/services/user-first-admin-credentials';

type Row = Record<string, any>;

function seeder(env: Record<string, string | undefined>, users: Row[] = [], accounts: Row[] = []) {
  const matches = (row: Row, where: Row) => Object.entries(where).every(([k, v]) => row[k] === v);
  const userRepository = {
    count: async () => users.length,
    countBy: async (where: Row) => users.filter((u) => matches(u, where)).length,
    findOneBy: async (where: Row) => users.find((u) => matches(u, where)) ?? null,
    save: async (u: Row) => { users.push(u); return u; },
  };
  const accountRepository = {
    findOneBy: async (where: Row) => accounts.find((a) => matches(a, where)) ?? null,
    save: async (a: Row) => { accounts.push(a); return a; },
  };
  const config = { get: (key: string) => env[key] };
  const hasher = { hash: async (p: string) => `hashed:${p}` };
  let n = 0;
  const ids = { create: () => `id-${++n}` };
  const service = new SeederService(userRepository as any, accountRepository as any, config as any, hasher as any, ids as any);
  return { start: () => service.onModuleInit(), users, accounts };
}

describe('first system administrator', () => {
  it('is created from ADMIN_EMAIL and ADMIN_PASSWORD on an installation without one', async () => {
    const s = seeder({ ADMIN_EMAIL: 'it@example.org', ADMIN_PASSWORD: 'a-long-own-secret' });
    await s.start();
    expect(s.users).toEqual([expect.objectContaining({ email: 'it@example.org', isSystemAdmin: true, password: 'hashed:a-long-own-secret' })]);
    expect(s.accounts).toHaveLength(1);
  });

  it('stops the start of a new installation when they are missing', async () => {
    await expect(seeder({}).start()).rejects.toThrow('set ADMIN_EMAIL and ADMIN_PASSWORD');
  });

  it('refuses a short password', () => {
    expect(firstAdminCredentialsProblem('it@example.org', 'short')).toMatch('at least 8');
  });

  it('ignores the variables once there is a system administrator, so changing their email does not bring a second one', async () => {
    const s = seeder({ ADMIN_EMAIL: 'admin@admin.com', ADMIN_PASSWORD: 'admin1234' }, [{ id: 'u1', email: 'it@example.org', isSystemAdmin: true, firstName: 'System' }], [{ ownerId: 'u1' }]);
    await s.start();
    expect(s.users).toHaveLength(1);
  });

  it('starts as before on an installation that never set them and already has an administrator', async () => {
    const s = seeder({}, [{ id: 'u1', email: 'admin@admin.com', isSystemAdmin: true }], [{ ownerId: 'u1' }]);
    await expect(s.start()).resolves.toBeUndefined();
  });

  it('does not take over an account that is not a system administrator', async () => {
    const s = seeder({ ADMIN_EMAIL: 'agent@example.org', ADMIN_PASSWORD: 'a-long-own-secret' }, [{ id: 'u2', email: 'agent@example.org', isSystemAdmin: false }]);
    await expect(s.start()).resolves.toBeUndefined();
    expect(s.users).toEqual([expect.objectContaining({ id: 'u2', isSystemAdmin: false })]);
  });

  it('keeps an installation that already has people running after an update, even without an administrator', async () => {
    const s = seeder({}, [{ id: 'u2', email: 'agent@example.org', isSystemAdmin: false }]);
    await expect(s.start()).resolves.toBeUndefined();
    expect(s.users).toHaveLength(1);
  });

  it('creates the administrator there once the variables are set', async () => {
    const s = seeder({ ADMIN_EMAIL: 'it@example.org', ADMIN_PASSWORD: 'a-long-own-secret' }, [{ id: 'u2', email: 'agent@example.org', isSystemAdmin: false }]);
    await s.start();
    expect(s.users.filter((u) => u.isSystemAdmin)).toEqual([expect.objectContaining({ email: 'it@example.org' })]);
  });
});
