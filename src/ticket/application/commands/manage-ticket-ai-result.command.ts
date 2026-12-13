import { Command } from '../../../shared/domain/command';
import { AccessDeniedError } from '../../../shared/domain/errors';
import { EnsureTicketAccess } from '../../domain/services/ticket-ensure-access';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../workspace/domain/permissions';
import { ShareTicketAiResult } from '../../domain/services/ticket-ai-result-share';
import { RemoveTicketAiResult } from '../../domain/services/ticket-ai-result-remove';
import { TicketAiResult } from '../../domain/entities/ticket-ai-result';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { TicketAiResultView, ticketAiResultView } from '../queries/list-ticket-ai-results.query';

interface Props {
  ticketId: string;
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
  resultId: string;
  /** Share it (true), take it back (false), or remove it (`remove`). */
  change: { shared: boolean } | 'remove';
}

/** Shares, unshares or removes an AI result of a ticket. Agents only; who may do what is in the domain services. */
export class ManageTicketAiResultCommand implements Command<Props, TicketAiResultView | { removed: true }> {
  constructor(
    private readonly ensureTicketAccess: EnsureTicketAccess,
    private readonly ensurePermission: EnsureWorkspacePermission,
    private readonly shareResult: ShareTicketAiResult,
    private readonly removeResult: RemoveTicketAiResult,
    private readonly createAuditLog: CreateAuditLogEntry,
  ) {}

  async execute(props: Props): Promise<TicketAiResultView | { removed: true }> {
    const access = { ticketId: props.ticketId, workspaceId: props.workspaceId, userId: props.userId, isSystemAdmin: props.isSystemAdmin };
    const viewer = await this.ensureTicketAccess.viewer(access);
    if (!viewer.isTeam) throw new AccessDeniedError('Only agents have AI results');

    if (props.change === 'remove') {
      const canEditDescription = viewer.level === 'full' && await this.ensurePermission
        .execute({ workspaceId: props.workspaceId, userId: props.userId, permission: PERMISSIONS.TICKET_EDIT_DESCRIPTION, isSystemAdmin: props.isSystemAdmin })
        .then(() => true, () => false);
      const removed = await this.removeResult.execute({ ticketId: props.ticketId, resultId: props.resultId, userId: props.userId, canEditDescription });
      await this.audit(AuditAction.AI_RESULT_REMOVED, removed, props);
      return { removed: true };
    }

    const result = await this.shareResult.execute({ ticketId: props.ticketId, resultId: props.resultId, userId: props.userId, shared: props.change.shared });
    await this.audit(props.change.shared ? AuditAction.AI_RESULT_SHARED : AuditAction.AI_RESULT_UNSHARED, result, props);
    return ticketAiResultView(result, props.userId);
  }

  /** Which result, of what kind and language, never its text. */
  private async audit(action: AuditAction, result: TicketAiResult, props: Props): Promise<void> {
    await this.createAuditLog.execute({
      action,
      category: AuditCategory.TICKET,
      level: AuditLevel.INFO,
      source: 'ui',
      entityType: 'ticket',
      entityId: props.ticketId,
      userId: props.userId,
      workspaceId: props.workspaceId,
      metadata: {
        ticketId: props.ticketId, resultId: result.getId(), kind: result.kind,
        ...(result.language ? { language: result.language } : {}),
        ...(result.userId && result.userId !== props.userId ? { ownerId: result.userId } : {}),
      },
    });
  }
}
