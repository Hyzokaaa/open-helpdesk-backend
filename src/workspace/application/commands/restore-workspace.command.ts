import { Command } from '../../../shared/domain/command';
import { EventPublisher } from '../../../shared/domain/event-publisher';
import { RestoreWorkspace } from '../../domain/services/workspace-restore';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { WorkspaceLifecycleEvent } from '../../../email/domain/events';
import { WORKSPACE_REACTIVATED_EVENT, WORKSPACE_SUSPENDED_EVENT } from '../../domain/suspension-events';

interface Props {
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
  /** What they agreed to beforehand, for the installation's gate. */
  confirmation?: unknown;
}

export interface RestoreWorkspaceResponse {
  id: string;
  name: string;
  slug: string;
}

export class RestoreWorkspaceCommand implements Command<Props, RestoreWorkspaceResponse> {
  constructor(
    private readonly restoreWorkspace: RestoreWorkspace,
    private readonly createAuditLog: CreateAuditLogEntry,
    private readonly eventPublisher?: EventPublisher,
  ) {}

  async execute(props: Props): Promise<RestoreWorkspaceResponse> {
    const { workspace, withOwner } = await this.restoreWorkspace.execute(props);

    await this.createAuditLog.execute({
      action: AuditAction.WORKSPACE_RESTORED,
      entityType: 'workspace',
      entityId: workspace.getId(),
      userId: props.userId,
      workspaceId: workspace.getId(),
      metadata: { name: workspace.name, slug: workspace.slug },
      category: AuditCategory.WORKSPACE,
      level: AuditLevel.INFO,
      source: 'ui',
    });

    const event: WorkspaceLifecycleEvent = {
      workspaceId: workspace.getId(),
      workspaceName: workspace.name,
      workspaceSlug: workspace.slug,
      accountId: workspace.accountId,
      purgeAt: null,
      actorUserId: props.userId,
    };
    this.eventPublisher?.emit('workspace.restored', event);
    // Its owner's suspension moved on while it was deleted: it follows them, as their other workspaces did
    if (withOwner) {
      this.eventPublisher?.emit(withOwner === 'suspended' ? WORKSPACE_SUSPENDED_EVENT : WORKSPACE_REACTIVATED_EVENT, { workspaceId: workspace.getId() });
      await this.createAuditLog.execute({
        action: withOwner === 'suspended' ? AuditAction.WORKSPACE_SUSPENDED : AuditAction.WORKSPACE_REACTIVATED,
        entityType: 'workspace', entityId: workspace.getId(), userId: props.userId, workspaceId: workspace.getId(),
        metadata: { name: workspace.name, slug: workspace.slug, withOwner: true, ...(withOwner === 'suspended' ? { reason: workspace.suspendedReason } : {}) },
        category: AuditCategory.WORKSPACE, level: AuditLevel.WARNING, source: 'ui',
      });
    }

    return { id: workspace.getId(), name: workspace.name, slug: workspace.slug };
  }
}
