import { AccessDeniedError, DomainValidationError } from '../../../../src/shared/domain/errors';
import { ListUsersQuery, userDirectoryFilter } from '../../../../src/user/application/queries/list-users.query';
import { LookupUsersQuery } from '../../../../src/user/application/queries/lookup-users.query';
import { User } from '../../../../src/user/domain/entities/user';
import { UserDirectorySortField, UserDirectoryStatus } from '../../../../src/user/domain/user-directory';
import { MockUserRepository } from '../../../mocks/mock-user.repository';
import { FakeS3Storage } from '../../../mocks/fake-s3-storage';

const page = { page: 1, limit: 20 };

describe('GET /users (ListUsersQuery)', () => {
  let users: MockUserRepository;

  beforeEach(() => {
    users = new MockUserRepository();
    ['alice', 'bob', 'carol'].forEach((id, i) => {
      users.seed(new User({
        id, email: `${id}@other-company.test`, password: 'x', firstName: id, lastName: 'X',
        isActive: id !== 'carol', isSystemAdmin: id === 'bob', isEmailVerified: true, language: 'en', theme: 'system',
        createdAt: new Date(Date.UTC(2026, 0, i + 1)),
      } as any));
    });
  });

  it('does not expose every user of the instance to an ordinary authenticated user', async () => {
    await expect(new ListUsersQuery(users).execute({ request: page, requestingUserIsAdmin: false })).rejects.toThrow(AccessDeniedError);
  });

  it('lists a page of users for a system admin, newest first, with the total', async () => {
    const result = await new ListUsersQuery(users).execute({ request: { page: 1, limit: 2 }, requestingUserIsAdmin: true });
    expect(result.items.map((u) => u.email)).toEqual(['carol@other-company.test', 'bob@other-company.test']);
    expect(result).toMatchObject({ total: 3, page: 1, limit: 2, activeAdmins: 1 });
    expect(result.items[0]).not.toHaveProperty('password');
  });

  it('searches names and emails, and filters by status', async () => {
    const found = await new ListUsersQuery(users).execute({ request: { ...page, search: ' BOB ' }, requestingUserIsAdmin: true });
    expect(found.items.map((u) => u.id)).toEqual(['bob']);
    const inactive = await new ListUsersQuery(users).execute({ request: { ...page, status: 'inactive' }, requestingUserIsAdmin: true });
    expect(inactive.items.map((u) => u.id)).toEqual(['carol']);
  });

  it('signs the photo of users who have one and leaves the rest null', async () => {
    const alice = await users.findById('alice');
    alice!.avatarKey = 'users/alice/avatar.png';
    const result = await new ListUsersQuery(users, new FakeS3Storage()).execute({ request: { ...page, sortBy: 'name' }, requestingUserIsAdmin: true });
    expect(result.items.map((u) => u.avatarUrl)).toEqual(['https://fake-s3.com/users/alice/avatar.png', null, null]);
  });
});

describe('userDirectoryFilter', () => {
  it('sorts text A→Z and the rest newest first unless told, and keeps pages in range', () => {
    expect(userDirectoryFilter({ page: 0, limit: 500 })).toMatchObject({ sortBy: UserDirectorySortField.CREATED_AT, sortOrder: 'desc', status: UserDirectoryStatus.ALL, page: 1, limit: 100 });
    expect(userDirectoryFilter({ sortBy: 'name', page: 1, limit: 20 })).toMatchObject({ sortOrder: 'asc' });
  });

  it('refuses an unknown column or status, unless the caller adds the column (the cloud\'s plan)', () => {
    expect(() => userDirectoryFilter({ sortBy: 'password', page: 1, limit: 20 })).toThrow(DomainValidationError);
    expect(() => userDirectoryFilter({ status: 'deleted', page: 1, limit: 20 })).toThrow(DomainValidationError);
    expect(userDirectoryFilter({ sortBy: 'planId', page: 1, limit: 20 }, ['planId']).sortBy).toBe('planId');
  });
});

describe('GET /users/lookup (LookupUsersQuery)', () => {
  let users: MockUserRepository;

  beforeEach(() => {
    users = new MockUserRepository();
    for (const id of ['ana', 'anabel', 'bob']) {
      users.seed(new User({ id, email: `${id}@x.test`, password: 'x', firstName: id, lastName: 'Y', isActive: true, isSystemAdmin: false, isEmailVerified: true, language: 'en', theme: 'system' }));
    }
  });

  it('finds a few people by what was typed, with only what a picker needs', async () => {
    const result = await new LookupUsersQuery(users).execute({ search: 'ana', limit: 5, requestingUserIsAdmin: true });
    expect(result.map((u) => u.id)).toEqual(['ana', 'anabel']);
    expect(Object.keys(result[0]).sort()).toEqual(['avatarUrl', 'email', 'firstName', 'id', 'isActive', 'lastName']);
  });

  it('answers nothing to an empty search and refuses others than system admins', async () => {
    expect(await new LookupUsersQuery(users).execute({ search: '  ', requestingUserIsAdmin: true })).toEqual([]);
    await expect(new LookupUsersQuery(users).execute({ search: 'a', requestingUserIsAdmin: false })).rejects.toThrow(AccessDeniedError);
  });
});
