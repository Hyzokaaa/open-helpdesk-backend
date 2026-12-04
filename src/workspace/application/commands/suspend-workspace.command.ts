import { AccessDeniedError } from '../../../shared/domain/errors';
import { EventPublisher } from '../../../shared/domain/event-publisher';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { SuspendWorkspace } from '../../domain/services/workspace-suspension';
import { WORKSPACE_SUSPENDED_EVENT } from '../../domain/suspension-events';

interface Props {
  workspaceId: string;
  reason: unknown;
  requestingUserId: string;
  requestingUserIsAdmin: boolean;
}

export class SuspendWorkspaceCommand {
  constructor(
    private readonly suspend: SuspendWorkspace,
    private readonly createAuditLog: CreateAuditLogEntry,
    private readonly events: EventPublisher,
  ) {}

  async execute(props: Props): Promise<{ id: string; suspendedAt: Date; suspendedReason: string }> {
    if (!props.requestingUserIsAdmin) throw new AccessDeniedError('Only system administrators can suspend a workspace');
    const workspace = await this.suspend.execute({ workspaceId: props.workspaceId, reason: props.reason, suspendedById: props.requestingUserId });
    this.events.emit(WORKSPACE_SUSPENDED_EVENT, { workspaceId: workspace.getId() });
    await this.createAuditLog.execute({
      action: AuditAction.WORKSPACE_SUSPENDED,
      category: AuditCategory.WORKSPACE,
      level: AuditLevel.WARNING,
      source: 'ui',
      entityType: 'workspace',
      entityId: workspace.getId(),
      userId: props.requestingUserId,
      workspaceId: workspace.getId(),
      metadata: { name: workspace.name, slug: workspace.slug, reason: workspace.suspendedReason },
    });
    return { id: workspace.getId(), suspendedAt: workspace.suspendedAt!, suspendedReason: workspace.suspendedReason! };
  }
}
