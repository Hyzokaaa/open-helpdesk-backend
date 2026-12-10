import { Query } from '../../../shared/domain/query';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../workspace/domain/permissions';
import { PEOPLE_LOOKUP_MAX } from '../../../workspace/domain/workspace-people';
import { AuditActorRepository } from '../../domain/repositories/audit-actor.repository';
import { AuditActorView, auditActorView } from '../../domain/audit-actor-view';

interface Props {
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
  search: string;
  limit?: number;
}

/**
 * Who acted in the workspace matching what was typed, for the audit log's person filter: also those
 * who left. Whoever may read the log may see them, as the log itself names them.
 */
export class LookupAuditActorsQuery implements Query<Props, AuditActorView[]> {
  constructor(
    private readonly repository: AuditActorRepository,
    private readonly ensurePermission: EnsureWorkspacePermission,
  ) {}

  async execute(props: Props): Promise<AuditActorView[]> {
    await this.ensurePermission.execute({
      workspaceId: props.workspaceId,
      userId: props.userId,
      permission: PERMISSIONS.AUDIT_LOG_VIEW,
      isSystemAdmin: props.isSystemAdmin,
    });
    const limit = Math.min(PEOPLE_LOOKUP_MAX, Math.max(1, props.limit ?? PEOPLE_LOOKUP_MAX));
    const found = await this.repository.lookupActors(props.workspaceId, props.search.slice(0, 200), limit);
    return found.map(auditActorView);
  }
}
