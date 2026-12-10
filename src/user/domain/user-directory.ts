/** Which people the installation's directory shows. */
export enum UserDirectoryStatus {
  ALL = 'all',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ADMINS = 'admins',
}

export enum UserDirectorySortField {
  NAME = 'name',
  EMAIL = 'email',
  CREATED_AT = 'createdAt',
  SIGNUP_CHANNEL = 'signupChannel',
  IS_ACTIVE = 'isActive',
  IS_SYSTEM_ADMIN = 'isSystemAdmin',
}

export interface UserDirectoryFilter {
  /** Text to find in names and email addresses. */
  search?: string;
  status: UserDirectoryStatus;
  sortBy: UserDirectorySortField;
  sortOrder: 'asc' | 'desc';
  page: number;
  limit: number;
}

/** Most people a picker shows for what was typed. */
export const USER_LOOKUP_MAX = 20;
