import { SelectQueryBuilder } from 'typeorm';
import { containsPattern, LIKE_ESCAPE } from '../../../../shared/infrastructure/typeorm/like-pattern';
import { UserDirectoryFilter, UserDirectorySortField, UserDirectoryStatus } from '../../../domain/user-directory';

/** The full name as searched and sorted. */
export const userFullName = (alias: string) => `LOWER(CONCAT_WS(' ', "${alias}"."firstName", "${alias}"."lastName"))`;

/**
 * The directory's search and status on a query over users (`alias`). Exported so the cloud, which
 * joins plans to the same list, searches and filters exactly like the core.
 */
export function applyUserDirectoryFilter<T extends object>(qb: SelectQueryBuilder<T>, alias: string, filter: Pick<UserDirectoryFilter, 'search' | 'status'>): SelectQueryBuilder<T> {
  if (filter.search) {
    qb.andWhere(`(${userFullName(alias)} ILIKE :dirSearch ${LIKE_ESCAPE} OR "${alias}"."email" ILIKE :dirSearch ${LIKE_ESCAPE})`, {
      dirSearch: containsPattern(filter.search.toLowerCase()),
    });
  }
  if (filter.status === UserDirectoryStatus.ACTIVE) qb.andWhere(`"${alias}"."isActive" = true`);
  if (filter.status === UserDirectoryStatus.INACTIVE) qb.andWhere(`"${alias}"."isActive" = false`);
  if (filter.status === UserDirectoryStatus.ADMINS) qb.andWhere(`"${alias}"."isSystemAdmin" = true`);
  return qb;
}

const SORT_COLUMNS: Record<UserDirectorySortField, (alias: string) => string> = {
  [UserDirectorySortField.NAME]: userFullName,
  [UserDirectorySortField.EMAIL]: (a) => `LOWER("${a}"."email")`,
  [UserDirectorySortField.CREATED_AT]: (a) => `"${a}"."createdAt"`,
  [UserDirectorySortField.SIGNUP_CHANNEL]: (a) => `LOWER("${a}"."signupSource"->>'channel')`,
  [UserDirectorySortField.IS_ACTIVE]: (a) => `"${a}"."isActive"`,
  [UserDirectorySortField.IS_SYSTEM_ADMIN]: (a) => `"${a}"."isSystemAdmin"`,
};

/** The directory's order, with the id last so a person never shows on two pages. */
export function orderUserDirectory<T extends object>(qb: SelectQueryBuilder<T>, alias: string, sortBy: UserDirectorySortField, sortOrder: 'asc' | 'desc', first = true): SelectQueryBuilder<T> {
  const direction = sortOrder === 'asc' ? 'ASC' : 'DESC';
  const expression = SORT_COLUMNS[sortBy](alias);
  if (first) qb.orderBy(expression, direction, 'NULLS LAST');
  else qb.addOrderBy(expression, direction, 'NULLS LAST');
  return qb.addOrderBy(`"${alias}"."id"`, 'ASC');
}
