import { User } from '../../src/user/domain/entities/user';
import { UserRepository } from '../../src/user/domain/repositories/user.repository';
import { PaginatedResult } from '../../src/shared/domain/paginated-result';
import { UserDirectoryFilter, UserDirectorySortField, UserDirectoryStatus } from '../../src/user/domain/user-directory';

const fullName = (u: User) => `${u.firstName} ${u.lastName}`.toLowerCase();
const matches = (u: User, search?: string) => !search || fullName(u).includes(search.toLowerCase()) || u.email.toLowerCase().includes(search.toLowerCase());

export class MockUserRepository implements UserRepository {
  private users: User[] = [];

  async create(user: User): Promise<void> {
    this.users.push(user);
  }

  async findById(id: string): Promise<User | null> {
    return this.users.find((u) => u.getId() === id) ?? null;
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.users.find((u) => u.email === email) ?? null;
  }

  async findAll(): Promise<User[]> {
    return this.users;
  }

  async findPage(filter: UserDirectoryFilter): Promise<PaginatedResult<User>> {
    const key = (u: User): string | number => {
      if (filter.sortBy === UserDirectorySortField.NAME) return fullName(u);
      if (filter.sortBy === UserDirectorySortField.EMAIL) return u.email.toLowerCase();
      return u.createdAt?.getTime() ?? 0;
    };
    const found = this.users
      .filter((u) => matches(u, filter.search))
      .filter((u) => filter.status === UserDirectoryStatus.ALL
        || (filter.status === UserDirectoryStatus.ACTIVE && u.isActive)
        || (filter.status === UserDirectoryStatus.INACTIVE && !u.isActive)
        || (filter.status === UserDirectoryStatus.ADMINS && u.isSystemAdmin))
      .sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0) * (filter.sortOrder === 'asc' ? 1 : -1));
    const start = (filter.page - 1) * filter.limit;
    return { items: found.slice(start, start + filter.limit), total: found.length, page: filter.page, limit: filter.limit };
  }

  async lookup(search: string, limit: number): Promise<User[]> {
    return this.users.filter((u) => matches(u, search)).slice(0, limit);
  }

  async countActiveAdmins(): Promise<number> {
    return this.users.filter((u) => u.isSystemAdmin && u.isActive).length;
  }

  async findByIds(ids: string[]): Promise<User[]> {
    return this.users.filter((u) => ids.includes(u.getId()));
  }

  async update(user: User): Promise<void> {
    const index = this.users.findIndex((u) => u.getId() === user.getId());
    if (index >= 0) this.users[index] = user;
  }

  async updateLanguage(ids: string[], language: string): Promise<{ changed: number; kept: number }> {
    const users = this.users.filter((u) => ids.includes(u.getId()) && u.language !== language);
    const changed = users.filter((u) => !u.languageChosen);
    changed.forEach((u) => { u.language = language; });
    return { changed: changed.length, kept: users.length - changed.length };
  }

  seed(user: User): void {
    this.users.push(user);
  }
}
