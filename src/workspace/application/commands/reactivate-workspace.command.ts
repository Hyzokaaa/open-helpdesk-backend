import { AccessDeniedError } from '../../../shared/domain/errors';
import { EventPublisher } from '../../../shared/domain/event-publisher';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { ReactivateWorkspace } from '../../domain/services/workspace-suspension';
import { WORKSPACE_REACTIVATED_EVENT } from '../../domain/suspension-events';

interface Props {
  workspaceId: string;
  requestingUserId: string;
  requestingUserIsAdmin: boolean;
}

export class ReactivateWorkspaceCommand {
  constructor(
    private readonly reactivate: ReactivateWorkspace,
    private readonly createAuditLog: CreateAuditLogEntry,
    private readonly events: EventPublisher,
  ) {}

  async execute(props: Props): Promise<{ id: string }> {
    if (!props.requestingUserIsAdmin) throw new AccessDeniedError('Only system administrators can reactivate a workspace');
    const { workspace, reason } = await this.reactivate.execute({ workspaceId: props.workspaceId });
    this.events.emit(WORKSPACE_REACTIVATED_EVENT, { workspaceId: workspace.getId() });
    await this.createAuditLog.execute({
      action: AuditAction.WORKSPACE_REACTIVATED,
      category: AuditCategory.WORKSPACE,
      level: AuditLevel.INFO,
      source: 'ui',
      entityType: 'workspace',
      entityId: workspace.getId(),
      userId: props.requestingUserId,
      workspaceId: workspace.getId(),
      metadata: { name: workspace.name, slug: workspace.slug, reason },
    });
    return { id: workspace.getId() };
  }
}
