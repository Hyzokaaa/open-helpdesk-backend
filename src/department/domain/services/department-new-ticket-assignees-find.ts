import { DepartmentRepository } from '../repositories/department.repository';
import { TicketAssignee } from '../../../ticket/domain/ticket-assignees';
import { TicketSource } from '../../../ticket/domain/enums/ticket-source.enum';
import { EnsureTicketAssignees } from '../../../ticket/domain/services/ticket-ensure-assignees';
import { ResolveAssigneePeople } from '../../../ticket/domain/services/ticket-assignee-people-resolve';

/** Who asked for the ticket, as the department's setting needs it. */
export interface DepartmentTicketRequester {
  reporterId: string;
  source: TicketSource;
}

/** Who the department gives the ticket to, and who it left out because they asked for it. */
export interface DepartmentAssignment {
  assignees: TicketAssignee[];
  /** Named in the setting but not given the ticket: its requester, or a team with nobody else in it. */
  skippedForRequester: TicketAssignee[];
}

/**
 * Who a new ticket of a department is assigned to, as the department says: only those who can
 * still take it (an agent who left, a team deleted or with nobody left in it drop out). Empty
 * leaves it in the queue.
 *
 * Never the one who asked for it: the setting is automatic, and someone who asks for something
 * does not get it to solve on their own. A team they are the only agent of is left out too (it
 * would leave the ticket out of the queue with nobody to do it). A ticket opened through the API
 * is registered by the key's creator, not asked for by them, so nobody is left out there.
 */
export class FindDepartmentNewTicketAssignees {
  constructor(
    private readonly departments: DepartmentRepository,
    private readonly ensureAssignees: EnsureTicketAssignees,
    /** Who works in a team; without it, only the requester named directly is left out. */
    private readonly people?: ResolveAssigneePeople,
  ) {}

  async execute(workspaceId: string, departmentId: string | null | undefined, requester?: DepartmentTicketRequester): Promise<DepartmentAssignment> {
    const none: DepartmentAssignment = { assignees: [], skippedForRequester: [] };
    if (!departmentId) return none;
    const department = await this.departments.findById(departmentId);
    if (!department || department.workspaceId !== workspaceId) return none;
    const valid: TicketAssignee[] = [];
    for (const assignee of department.newTicketAssignees) {
      try {
        valid.push(...(await this.ensureAssignees.execute(workspaceId, [assignee])));
      } catch {
        // No longer someone who can take it: left out
      }
    }
    if (!requester || requester.source === TicketSource.API) return { assignees: valid, skippedForRequester: [] };

    const assignees: TicketAssignee[] = [];
    const skippedForRequester: TicketAssignee[] = [];
    for (const a of valid) {
      const onlyTheRequester = a.type === 'agent'
        ? a.id === requester.reporterId
        : !!this.people && (await this.people.execute([a], workspaceId)).every((id) => id === requester.reporterId);
      (onlyTheRequester ? skippedForRequester : assignees).push(a);
    }
    return { assignees, skippedForRequester };
  }
}
