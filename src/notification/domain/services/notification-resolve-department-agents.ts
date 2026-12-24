import { Department } from '../../../department/domain/entities/department';
import { DepartmentRepository } from '../../../department/domain/repositories/department.repository';
import { FindDepartmentAgents } from '../../../department/domain/services/department-agents-find';
import { Ticket } from '../../../ticket/domain/entities/ticket';
import { hasAssignees } from '../../../ticket/domain/ticket-assignees';
import { isRequesterOnly } from '../../../ticket/domain/ticket-requester-side';
import { isClosedStatus } from '../../../ticket/domain/ticket-status-behaviour';
import { User } from '../../../user/domain/entities/user';
import { UserRepository } from '../../../user/domain/repositories/user.repository';
import { WorkspaceRole } from '../../../workspace/domain/enums/workspace-role.enum';
import { WorkspaceMemberRepository } from '../../../workspace/domain/repositories/workspace-member.repository';

const STAFF_ROLES = new Set<WorkspaceRole>([WorkspaceRole.ADMIN, WorkspaceRole.SUPERVISOR, WorkspaceRole.AGENT]);

export interface DepartmentAgentsToTell {
  department: Department;
  agents: User[];
}

/**
 * The agents to tell that a ticket waits in their department with nobody assigned: those in it
 * directly and through its teams, each once. Only who still works in the workspace: nobody
 * deactivated, suspended or turned into a customer. Whoever asked for the ticket is its customer
 * side, also when they are of the department. Null when there is nothing to tell: no department (or
 * one that was deleted), somebody already has the ticket, or it is closed (nothing left to take).
 */
export class ResolveDepartmentAgents {
  constructor(
    private readonly departments: DepartmentRepository,
    private readonly departmentAgents: FindDepartmentAgents,
    private readonly members: WorkspaceMemberRepository,
    private readonly users: UserRepository,
  ) {}

  /** For a ticket that was just created, as it is now: born closed by an email rule, or closed since, tells nobody. */
  async forNewTicket(ticket: Ticket): Promise<DepartmentAgentsToTell | null> {
    if (!ticket.departmentId || hasAssignees(ticket) || isClosedStatus(ticket.status)) return null;
    // A deleted department keeps its tickets and its members' rows, but it is nobody's work
    const department = await this.departments.findById(ticket.departmentId);
    if (!department || department.workspaceId !== ticket.workspaceId) return null;

    const ids = (await this.departmentAgents.execute(department.getId())).filter((id) => !isRequesterOnly(ticket, id));
    if (ids.length === 0) return { department, agents: [] };
    const staff = (await this.members.findByWorkspaceAndUsers(ticket.workspaceId, ids))
      .filter((m) => STAFF_ROLES.has(m.role) && !m.suspended)
      .map((m) => m.userId);
    const agents = staff.length > 0 ? (await this.users.findByIds(staff)).filter((u) => u.isActive) : [];
    return { department, agents };
  }

  /** For a ticket moved to a department: nothing either when it is no longer there. */
  async forMovedTicket(ticket: Ticket, departmentId: string): Promise<DepartmentAgentsToTell | null> {
    if (ticket.deletedAt || ticket.departmentId !== departmentId) return null;
    return this.forNewTicket(ticket);
  }
}
