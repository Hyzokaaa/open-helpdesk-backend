import { DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { ALL_CUSTOMER_NOTICES } from '../../../ticket/domain/customer-notices';
import { TicketCustomerNotice } from '../../../ticket/domain/enums/ticket-customer-notice.enum';
import { WorkspaceRole } from '../enums/workspace-role.enum';
import { WorkspaceMemberRepository } from '../repositories/workspace-member.repository';

interface Props {
  workspaceId: string;
  userId: string;
  muted: string[];
}

/**
 * Which kinds of customer email the workspace stops for one of its contacts (the team gets no
 * customer emails). Unknown kinds are refused; each kind is kept once, in the catalogue's order.
 */
export class SetMemberCustomerNotices {
  constructor(private readonly members: WorkspaceMemberRepository) {}

  async execute(props: Props): Promise<{ before: TicketCustomerNotice[]; after: TicketCustomerNotice[] }> {
    const member = await this.members.findByWorkspaceAndUser(props.workspaceId, props.userId);
    if (!member) throw new EntityNotFoundError('Member not found');
    if (member.role !== WorkspaceRole.USER) throw new DomainValidationError('Only contacts get customer emails');
    const unknown = props.muted.filter((kind) => !ALL_CUSTOMER_NOTICES.includes(kind as TicketCustomerNotice));
    if (unknown.length > 0) throw new DomainValidationError(`Unknown kind of email: ${unknown.join(', ')}`);

    const before = member.mutedCustomerNotices;
    member.mutedCustomerNotices = ALL_CUSTOMER_NOTICES.filter((kind) => props.muted.includes(kind));
    await this.members.update(member);
    return { before, after: member.mutedCustomerNotices };
  }
}
