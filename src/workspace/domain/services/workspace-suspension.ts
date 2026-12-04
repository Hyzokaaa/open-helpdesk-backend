import { DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { Workspace } from '../entities/workspace';
import { WorkspaceRepository } from '../repositories/workspace.repository';

export const SUSPENSION_REASON_MAX = 500;

/** A reason is required: it is what members see and what the audit log keeps. */
export function parseSuspensionReason(reason: unknown): string {
  const text = typeof reason === 'string' ? reason.trim() : '';
  if (!text) throw new DomainValidationError('A reason is required to suspend');
  if (text.length > SUSPENSION_REASON_MAX) throw new DomainValidationError(`The reason can be at most ${SUSPENSION_REASON_MAX} characters`);
  return text;
}

interface SuspendProps {
  workspaceId: string;
  reason: unknown;
  suspendedById: string;
  /** Suspended because its owner was: it comes back with the owner. */
  withOwner?: boolean;
  now?: Date;
}

/**
 * Turns a workspace off for everyone and everything until a system administrator reactivates it:
 * no access, no portal, no API, no mailboxes read, nothing sent. Unlike deleting, nothing is
 * scheduled to be erased.
 */
export class SuspendWorkspace {
  constructor(private readonly repository: WorkspaceRepository) {}

  async execute(props: SuspendProps): Promise<Workspace> {
    const reason = parseSuspensionReason(props.reason);
    const workspace = await this.repository.findByIdIncludingSuspended(props.workspaceId);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');
    if (workspace.isSuspended()) throw new DomainValidationError('The workspace is already suspended');
    const at = props.now ?? new Date();
    await this.repository.suspend(workspace.getId(), { userId: props.suspendedById, reason, withOwner: props.withOwner ?? false, at });
    workspace.suspendedAt = at;
    workspace.suspendedById = props.suspendedById;
    workspace.suspendedReason = reason;
    workspace.suspendedWithOwner = props.withOwner ?? false;
    return workspace;
  }
}

/** Turns a suspended workspace back on; when it ran is kept, for the email that arrived meanwhile. */
export class ReactivateWorkspace {
  constructor(private readonly repository: WorkspaceRepository) {}

  async execute(props: { workspaceId: string; now?: Date }): Promise<{ workspace: Workspace; reason: string | null }> {
    const workspace = await this.repository.findByIdIncludingSuspended(props.workspaceId);
    if (!workspace) throw new EntityNotFoundError('Workspace not found');
    if (!workspace.isSuspended()) throw new DomainValidationError('The workspace is not suspended');
    const reason = workspace.suspendedReason;
    await this.repository.reactivate(workspace.getId(), props.now ?? new Date());
    return { workspace: (await this.repository.findByIdIncludingSuspended(workspace.getId()))!, reason };
  }
}
