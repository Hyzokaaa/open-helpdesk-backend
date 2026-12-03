import { SortOptions } from '../../../shared/domain/sort-options';
import { User } from '../entities/user';

export interface UserRepository {
  create(user: User): Promise<void>;
  findById(id: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  findAll(sort?: SortOptions): Promise<User[]>;
  findByIds(ids: string[]): Promise<User[]>;
  /**
   * Sets the language of these users at once, except those who picked their own in Preferences;
   * resolves to how many had another one and how many of those were kept
   */
  updateLanguage(ids: string[], language: string): Promise<{ changed: number; kept: number }>;
  update(user: User): Promise<void>;
}
