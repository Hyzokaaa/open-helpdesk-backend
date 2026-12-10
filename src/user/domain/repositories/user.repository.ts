import { SortOptions } from '../../../shared/domain/sort-options';
import { User } from '../entities/user';
import { PaginatedResult } from '../../../shared/domain/paginated-result';
import { UserDirectoryFilter } from '../user-directory';

export interface UserRepository {
  create(user: User): Promise<void>;
  findById(id: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  findAll(sort?: SortOptions): Promise<User[]>;
  findByIds(ids: string[]): Promise<User[]>;
  /** The installation's directory: searched, filtered, sorted and paged in the database. */
  findPage(filter: UserDirectoryFilter): Promise<PaginatedResult<User>>;
  /** People whose name or email holds the text, for pickers; the closest first. */
  lookup(search: string, limit: number): Promise<User[]>;
  /** Active system administrators: the last one cannot lose the role nor be deactivated. */
  countActiveAdmins(): Promise<number>;
  /**
   * Sets the language of these users at once, except those who picked their own in Preferences;
   * resolves to how many had another one and how many of those were kept
   */
  updateLanguage(ids: string[], language: string): Promise<{ changed: number; kept: number }>;
  update(user: User): Promise<void>;
}
