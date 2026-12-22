import { AccessDeniedError } from '../../shared/domain/errors';

/**
 * Optional extension point: an installation may stop some workspaces from changing their data for a
 * while, though they are neither suspended nor deleted (they can still be read). The core registers no
 * provider: without one, every workspace may write. It is asked on the routes that reach a workspace
 * without naming it in the URL (the portal by link, survey answers, attachments by id); the routes with
 * the workspace in the URL can be stopped by the provider's own guard.
 */
export const WORKSPACE_WRITE_GATE = 'WORKSPACE_WRITE_GATE';

/** Why a workspace may not write: a stable code for the client, and an English message. */
export interface WorkspaceWriteRefusal {
  code: string;
  message: string;
}

export interface WorkspaceWriteGate {
  /** Null when the workspace may write now; otherwise why not. */
  refusal(workspaceId: string): Promise<WorkspaceWriteRefusal | null>;
}

/** Refused by the installation's write gate; its code says why. */
export class WorkspaceWriteRefusedError extends AccessDeniedError {}
