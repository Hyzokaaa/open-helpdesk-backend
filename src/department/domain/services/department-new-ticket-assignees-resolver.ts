import { DepartmentRepository } from '../repositories/department.repository';
import { TeamRepository } from '../../../team/domain/repositories/team.repository';
import { TeamMemberRepository } from '../../../team/domain/repositories/team-member.repository';
import { WorkspaceMemberRepository } from '../../../workspace/domain/repositories/workspace-member.repository';
import { EnsureTicketAssignee } from '../../../ticket/domain/services/ticket-ensure-assignee';
import { EnsureTicketAssignees } from '../../../ticket/domain/services/ticket-ensure-assignees';
import { ResolveAssigneePeople } from '../../../ticket/domain/services/ticket-assignee-people-resolve';
import { DepartmentAssignment, DepartmentTicketRequester, FindDepartmentNewTicketAssignees } from './department-new-ticket-assignees-find';

/** Who a department sends a ticket to: given who asked for it, never them. */
export type DepartmentNewTicketAssignees = (workspaceId: string, departmentId: string | null | undefined, requester?: DepartmentTicketRequester) => Promise<DepartmentAssignment>;

/** What creating a ticket asks to know who its department sends it to, built from the repositories at hand. */
export function departmentNewTicketAssignees(repos: {
  departments: DepartmentRepository;
  teams: TeamRepository;
  teamMembers: TeamMemberRepository;
  members: WorkspaceMemberRepository;
}): DepartmentNewTicketAssignees {
  const people = new ResolveAssigneePeople(repos.teamMembers, repos.members);
  const ensure = new EnsureTicketAssignees(new EnsureTicketAssignee(repos.members), repos.teams, people);
  const find = new FindDepartmentNewTicketAssignees(repos.departments, ensure, people);
  return (workspaceId, departmentId, requester) => find.execute(workspaceId, departmentId, requester);
}
