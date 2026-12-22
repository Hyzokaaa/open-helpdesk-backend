import { Command } from '../../../shared/domain/command';
import { ChangeWorkspaceMemberRole } from '../../domain/services/workspace-change-member-role';
import { WorkspaceRole } from '../../domain/enums/workspace-role.enum';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { EventPublisher } from '../../../shared/domain/event-publisher';
import { WORKSPACE_MEMBER_ROLE_CHANGED_EVENT, WorkspaceMemberRoleChangedEvent } from '../../domain/workspace-member-events';

interface Props {
  workspaceId: string;
  targetUserId: string;
  newRole: WorkspaceRole;
  requestingUserId: string;
  isSystemAdmin: boolean;
  targetLabel: string;
}

export interface ChangeMemberRoleResponse {
  userId: string;
  role: WorkspaceRole;
}

export class ChangeMemberRoleCommand implements Command<Props, ChangeMemberRoleResponse> {
  constructor(
    private readonly changeRole: ChangeWorkspaceMemberRole,
    private readonly createAuditLog: CreateAuditLogEntry,
    private readonly eventPublisher: EventPublisher,
  ) {}

  async execute(props: Props): Promise<ChangeMemberRoleResponse> {
    const { member, previousRole } = await this.changeRole.execute(props);

    if (previousRole !== member.role) {
      const changed: WorkspaceMemberRoleChangedEvent = {
        workspaceId: props.workspaceId,
        userId: member.userId,
        previousRole,
        role: member.role,
        actorId: props.requestingUserId,
      };
      this.eventPublisher.emit(WORKSPACE_MEMBER_ROLE_CHANGED_EVENT, changed);
    }

    await this.createAuditLog.execute({
      action: AuditAction.MEMBER_ROLE_CHANGED,
      entityType: 'workspace-member',
      entityId: props.targetUserId,
      userId: props.requestingUserId,
      workspaceId: props.workspaceId,
      metadata: {
        target: props.targetLabel,
        before: { role: previousRole },
        after: { role: props.newRole },
      },
      category: AuditCategory.WORKSPACE,
      // Gaining or losing admin is what matters most in a role change
      level: previousRole === WorkspaceRole.ADMIN || props.newRole === WorkspaceRole.ADMIN
        ? AuditLevel.WARNING
        : AuditLevel.INFO,
      source: 'ui',
    });

    return { userId: member.userId, role: member.role };
  }
}
