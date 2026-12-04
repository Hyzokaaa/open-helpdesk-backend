/** Emitted when a workspace is turned off or back on, so what runs on its own (open sockets, mailbox polling) follows at once. */
export const WORKSPACE_SUSPENDED_EVENT = 'workspace.suspended';
export const WORKSPACE_REACTIVATED_EVENT = 'workspace.reactivated';

export interface WorkspaceSuspensionChangedEvent {
  workspaceId: string;
}
