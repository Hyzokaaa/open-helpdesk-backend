import { QueryFailedError } from 'typeorm';

/** Whether a write failed because a row still points at the one it removed, or at one that does not exist (Postgres 23503). */
export function isForeignKeyViolation(error: unknown): boolean {
  return error instanceof QueryFailedError && (error as QueryFailedError & { code?: string }).code === '23503';
}
