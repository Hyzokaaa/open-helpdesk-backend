/** What can be deleted and kept, recoverable, until it is purged (workspaces have their own flow). */
export enum DeletedItemKind {
  TICKET = 'ticket',
  PROJECT = 'project',
  DEPARTMENT = 'department',
  TEAM = 'team',
  ORGANIZATION = 'organization',
}

export const DELETED_ITEM_KINDS = Object.values(DeletedItemKind);

export function parseDeletedItemKind(value: unknown): DeletedItemKind | null {
  return DELETED_ITEM_KINDS.includes(value as DeletedItemKind) ? (value as DeletedItemKind) : null;
}
