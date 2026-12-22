import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, Repository } from 'typeorm';
import { SortOptions } from '../../../../shared/domain/sort-options';
import { User } from '../../../domain/entities/user';
import { UserRepository } from '../../../domain/repositories/user.repository';
import { UserModel } from '../models/user.model';
import { UserSignupMethod } from '../../../domain/enums/user-signup-method.enum';
import { PaginatedResult } from '../../../../shared/domain/paginated-result';
import { LIKE_ESCAPE, startsWithPattern } from '../../../../shared/infrastructure/typeorm/like-pattern';
import { UserDirectoryFilter, UserDirectoryStatus } from '../../../domain/user-directory';
import { userSearchText } from '../../../../shared/domain/search-text';
import { applyUserDirectoryFilter, orderUserDirectory, userFullName } from './user-directory-query';

@Injectable()
export class TypeOrmUserRepository implements UserRepository {
  constructor(
    @InjectRepository(UserModel)
    private readonly repository: Repository<UserModel>,
  ) {}

  async create(user: User): Promise<void> {
    const model = this.toModel(user);
    await this.repository.save(model);
  }

  async findById(id: string): Promise<User | null> {
    const model = await this.repository.findOneBy({ id });
    return model ? this.toDomain(model) : null;
  }

  async findByEmail(email: string): Promise<User | null> {
    const model = await this.repository.findOneBy({ email });
    return model ? this.toDomain(model) : null;
  }

  private static readonly VALID_SORT_FIELDS: Record<string, { col: string; lower: boolean }> = {
    firstName: { col: 'user.firstName', lower: true },
    lastName: { col: 'user.lastName', lower: true },
    email: { col: 'user.email', lower: true },
    isSystemAdmin: { col: 'user.isSystemAdmin', lower: false },
    isActive: { col: 'user.isActive', lower: false },
    createdAt: { col: 'user.createdAt', lower: false },
    signupChannel: { col: `"user"."signupSource"->>'channel'`, lower: true },
  };

  async findAll(sort?: SortOptions): Promise<User[]> {
    const qb = this.repository.createQueryBuilder('user');
    const field = TypeOrmUserRepository.VALID_SORT_FIELDS[sort?.sortBy ?? '']
      ?? { col: 'user.createdAt', lower: false };
    const sortOrder = sort?.sortOrder === 'ASC' ? 'ASC' : 'DESC';
    const expr = field.lower ? `LOWER(${field.col})` : field.col;
    // Accounts without a signup source go last whichever way the list is sorted
    qb.orderBy(expr, sortOrder, 'NULLS LAST');
    const models = await qb.getMany();
    return models.map((m) => this.toDomain(m));
  }

  async findPage(filter: UserDirectoryFilter): Promise<PaginatedResult<User>> {
    const qb = this.repository.createQueryBuilder('user');
    applyUserDirectoryFilter(qb, 'user', filter);
    orderUserDirectory(qb, 'user', filter.sortBy, filter.sortOrder);
    const [models, total] = await qb.skip((filter.page - 1) * filter.limit).take(filter.limit).getManyAndCount();
    return { items: models.map((m) => this.toDomain(m)), total, page: filter.page, limit: filter.limit };
  }

  async lookup(search: string, limit: number): Promise<User[]> {
    const qb = this.repository.createQueryBuilder('user');
    applyUserDirectoryFilter(qb, 'user', { search, status: UserDirectoryStatus.ALL });
    // Those whose name or email starts with the text before those that only contain it
    qb.orderBy(`CASE WHEN ${userFullName('user')} LIKE :lookupStart ${LIKE_ESCAPE} OR LOWER("user"."email") LIKE :lookupStart ${LIKE_ESCAPE} THEN 0 ELSE 1 END`, 'ASC')
      .setParameter('lookupStart', startsWithPattern(search.toLowerCase()))
      .addOrderBy(userFullName('user'), 'ASC')
      .addOrderBy('"user"."id"', 'ASC');
    const models = await qb.take(limit).getMany();
    return models.map((m) => this.toDomain(m));
  }

  async countActiveAdmins(): Promise<number> {
    return this.repository.countBy({ isSystemAdmin: true, isActive: true });
  }

  async findByIds(ids: string[]): Promise<User[]> {
    if (ids.length === 0) return [];
    const models = await this.repository.findBy({ id: In(ids) });
    return models.map((m) => this.toDomain(m));
  }

  async update(user: User): Promise<void> {
    const model = this.toModel(user);
    await this.repository.save(model);
  }

  async updateLanguage(ids: string[], language: string): Promise<{ changed: number; kept: number }> {
    let changed = 0;
    let kept = 0;
    // In batches: a workspace can hold thousands of customers, more than one query takes as parameters
    for (let i = 0; i < ids.length; i += 1000) {
      const batch = In(ids.slice(i, i + 1000));
      const result = await this.repository.update({ id: batch, language: Not(language), languageChosen: false }, { language });
      changed += result.affected ?? 0;
      kept += await this.repository.countBy({ id: batch, language: Not(language), languageChosen: true });
    }
    return { changed, kept };
  }

  private toDomain(model: UserModel): User {
    return new User({
      id: model.id,
      email: model.email,
      password: model.password,
      firstName: model.firstName,
      lastName: model.lastName,
      isActive: model.isActive,
      suspendedReason: model.suspendedReason ?? null,
      activeBeforeSuspension: model.activeBeforeSuspension ?? null,
      isSystemAdmin: model.isSystemAdmin,
      isEmailVerified: model.isEmailVerified,
      language: model.language,
      languageChosen: model.languageChosen,
      theme: model.theme,
      dateFormat: model.dateFormat,
      timezone: model.timezone,
      ticketOpenMode: model.ticketOpenMode ?? null,
      autoCreated: model.autoCreated,
      emailsDisabled: model.emailsDisabled,
      authProvider: model.authProvider,
      avatarKey: model.avatarKey,
      signupMethod: (model.signupMethod as UserSignupMethod | null) ?? null,
      signupSource: model.signupSource ?? null,
      createdAt: model.createdAt ?? null,
    });
  }

  private toModel(user: User): UserModel {
    const model = new UserModel();
    model.id = user.getId();
    model.email = user.email;
    model.password = user.password;
    model.firstName = user.firstName;
    model.lastName = user.lastName;
    model.searchText = userSearchText(user.firstName, user.lastName, user.email);
    model.isActive = user.isActive;
    model.suspendedReason = user.suspendedReason;
    model.activeBeforeSuspension = user.activeBeforeSuspension;
    model.isSystemAdmin = user.isSystemAdmin;
    model.isEmailVerified = user.isEmailVerified;
    model.language = user.language;
    model.languageChosen = user.languageChosen;
    model.theme = user.theme;
    model.dateFormat = user.dateFormat;
    model.timezone = user.timezone;
    model.ticketOpenMode = user.ticketOpenMode;
    model.autoCreated = user.autoCreated;
    model.emailsDisabled = user.emailsDisabled;
    model.authProvider = user.authProvider;
    model.avatarKey = user.avatarKey;
    model.signupMethod = user.signupMethod;
    model.signupSource = user.signupSource;
    return model;
  }
}
