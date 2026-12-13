import { Command } from '../../../shared/domain/command';
import { EntityNotFoundError } from '../../../shared/domain/errors';
import { TicketRepository } from '../../domain/repositories/ticket.repository';
import { EnsureTicketAccess } from '../../domain/services/ticket-ensure-access';
import { SetTicketCustomerNotices } from '../../domain/services/ticket-set-customer-notices';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../workspace/domain/permissions';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { CustomerNotices } from '../../domain/customer-notices';
import { isClosedStatus } from '../../domain/ticket-status-behaviour';

interface Props {
  ticketId: string;
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
  muted: unknown;
  mutedChannels?: unknown;
}

export interface SetTicketCustomerNoticesResponse {
  id: string;
  customerNotices: CustomerNotices;
}

/** The ticket's customer emails, changed by whoever may edit the ticket; recorded with before and after. */
export class SetTicketCustomerNoticesCommand implements Command<Props, SetTicketCustomerNoticesResponse> {
  constructor(
    private readonly setCustomerNotices: SetTicketCustomerNotices,
    private readonly ticketRepository: TicketRepository,
    private readonly ensureTicketAccess: EnsureTicketAccess,
    private readonly ensurePermission: EnsureWorkspacePermission,
    private readonly createAuditLog: CreateAuditLogEntry,
    /** The agent's name as it is shown on the ticket ("set by Ana"). */
    private readonly displayName: (userId: string) => Promise<string>,
  ) {}

  async execute(props: Props): Promise<SetTicketCustomerNoticesResponse> {
    await this.ensureTicketAccess.ensureFull(props);
    const ticket = await this.ticketRepository.findById(props.ticketId);
    if (!ticket || ticket.workspaceId !== props.workspaceId) throw new EntityNotFoundError('Ticket not found');
    // The same permission as editing the ticket
    await this.ensurePermission.execute({
      workspaceId: props.workspaceId,
      userId: props.userId,
      permission: isClosedStatus(ticket.status) ? PERMISSIONS.TICKET_EDIT_DISCARDED : PERMISSIONS.TICKET_EDIT_DESCRIPTION,
      isSystemAdmin: props.isSystemAdmin,
    });

    const { before, after } = await this.setCustomerNotices.execute({
      ticketId: props.ticketId,
      workspaceId: props.workspaceId,
      muted: props.muted,
      mutedChannels: props.mutedChannels,
      by: { userId: props.userId, name: await this.displayName(props.userId) },
    });

    await this.createAuditLog.execute({
      action: AuditAction.TICKET_CUSTOMER_NOTICES_CHANGED,
      entityType: 'ticket',
      entityId: props.ticketId,
      userId: props.userId,
      workspaceId: props.workspaceId,
      metadata: { ticketName: ticket.name, before, after },
      category: AuditCategory.TICKET,
      level: AuditLevel.INFO,
      source: 'ui',
    });

    return { id: props.ticketId, customerNotices: after };
  }
}
