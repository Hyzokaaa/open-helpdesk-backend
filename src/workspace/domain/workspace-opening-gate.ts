import { DomainError } from '../../shared/domain/errors';

/**
 * Optional extension point: an installation may have a say when a workspace is about to exist again or
 * for the first time (created, or restored after being deleted). The core registers no provider: without
 * one, whoever may create or restore a workspace just does.
 */
export const WORKSPACE_OPENING_GATE = 'WORKSPACE_OPENING_GATE';

/** Someone allowed to by the core is creating or restoring a workspace. */
export interface WorkspaceOpening {
  kind: 'create' | 'restore';
  /** The deleted one; null when creating. */
  workspaceId: string | null;
  name: string;
  /** Who owns the account it belongs to; null for a deleted one whose account has gone. */
  ownerId: string | null;
  userId: string;
  isSystemAdmin: boolean;
  /** What the person agreed to beforehand, as the gate asked for it; not looked at by the core. */
  confirmation?: unknown;
}

export interface WorkspaceOpeningGate {
  /**
   * Runs `run`, which creates or restores the workspace, or throws WorkspaceOpeningRefusedError or
   * WorkspaceOpeningConfirmationError without running it. It decides and runs as one step, so two
   * openings of the same owner at once are judged one after the other.
   */
  open<T>(opening: WorkspaceOpening, run: () => Promise<T>): Promise<T>;
}

/** The installation does not let this workspace be opened; the code says why. Answered as a 403 with errorCode. */
export class WorkspaceOpeningRefusedError extends DomainError {
  constructor(message: string, readonly errorCode: string) {
    super(message, errorCode);
  }
}

export const WORKSPACE_CONFIRMATION_REQUIRED = 'WORKSPACE_CONFIRMATION_REQUIRED';

/**
 * It can be opened once the person agrees to `details` (what they are, the extension knows), by sending
 * the request again with its confirmation. Answered as a 409 with errorCode and details.
 */
export class WorkspaceOpeningConfirmationError extends DomainError {
  constructor(message: string, readonly details: object) {
    super(message, WORKSPACE_CONFIRMATION_REQUIRED);
  }
}

/** Through the installation's gate when there is one. */
export function openWorkspace<T>(gate: WorkspaceOpeningGate | null | undefined, opening: WorkspaceOpening, run: () => Promise<T>): Promise<T> {
  return gate ? gate.open(opening, run) : run();
}
