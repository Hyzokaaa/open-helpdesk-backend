/**
 * Published as 'workspace.created' when someone creates a workspace by hand (the app or onboarding),
 * after it exists with its creator as admin. Extensions use it to act on a first workspace.
 */
export interface WorkspaceCreatedEvent {
  workspaceId: string;
  /** The account it belongs to; null only for installations whose creators have none. */
  accountId: string | null;
  creatorUserId: string;
}

export const WORKSPACE_CREATED_EVENT = 'workspace.created';
