import { WorkspaceMember } from '../entities/workspace-member';
import { AccountStaffMembership, AccountWorkspaceStaff, WorkspaceMemberCounts, WorkspacePersonEntry } from '../workspace-people';
import { ContactDirectoryFilter, MemberDirectoryFilter, StaffDirectoryFilter, WorkspacePersonRow } from '../workspace-people-directory';
import { PaginatedResult } from '../../../shared/domain/paginated-result';

export interface WorkspaceMemberRepository {
  create(member: WorkspaceMember): Promise<void>;
  findByWorkspaceId(workspaceId: string): Promise<WorkspaceMember[]>;
  /** Their memberships, newest workspace first. */
  findByUserId(userId: string): Promise<WorkspaceMember[]>;
  findByWorkspaceAndUser(workspaceId: string, userId: string): Promise<WorkspaceMember | null>;
  /** The memberships of these people in the workspace; whoever is not a member is left out. */
  findByWorkspaceAndUsers(workspaceId: string, userIds: string[]): Promise<WorkspaceMember[]>;
  update(member: WorkspaceMember): Promise<void>;
  delete(id: string): Promise<void>;
  findByWorkspaceIdOrderByCreatedAt(workspaceId: string): Promise<WorkspaceMember[]>;
  findByOrganizationId(organizationId: string): Promise<WorkspaceMember[]>;
  /**
   * The staff memberships (admins, supervisors, agents) in every live workspace of the account, suspended
   * members and suspended workspaces included (flagged); deleted workspaces are left out. A person in two workspaces appears twice.
   */
  findStaffOfAccount(accountId: string): Promise<AccountStaffMembership[]>;
  /**
   * Every live workspace of the account (not deleted, not suspended), oldest first, with how many of its
   * staff are active (not suspended there, their account not deactivated); those left with none are
   * listed too. One query, so a workspace is never seen without its staff.
   */
  findActiveStaffByWorkspace(accountId: string): Promise<AccountWorkspaceStaff[]>;
  /** The same count for one workspace, also while it is deleted or suspended: who would work in it if it came back. */
  countActiveStaff(workspaceId: string): Promise<number>;
  /** How many members it has in each role, counted without loading them. */
  countByRole(workspaceId: string): Promise<WorkspaceMemberCounts>;
  /**
   * Staff whose name or email holds the text (all of them, by name, when it is empty), not suspended:
   * for pickers. Those whose name or email starts with it come first.
   */
  lookupStaff(workspaceId: string, search: string, limit: number): Promise<WorkspacePersonEntry[]>;
  /**
   * Everyone in the workspace whose name or email holds the text, any role: contacts first, then the
   * staff; within each, those whose name or email starts with it first. For contact pickers.
   */
  lookupPeople(workspaceId: string, search: string, limit: number): Promise<WorkspacePersonEntry[]>;
  /** The active contacts of one organization matching what was typed (all by name when empty). */
  lookupOrganizationContacts(workspaceId: string, organizationId: string, search: string, limit: number): Promise<WorkspacePersonEntry[]>;
  /** These people, those still in the workspace (any role); the rest are left out. */
  findPeople(workspaceId: string, userIds: string[]): Promise<WorkspacePersonEntry[]>;
  /** The member with exactly this email (case aside), any role, or null. */
  findPersonByEmail(workspaceId: string, email: string): Promise<WorkspacePersonEntry | null>;
  /** The staff (admins, supervisors, agents) searched, filtered, sorted and paged: the Members page. */
  findStaffPage(workspaceId: string, filter: StaffDirectoryFilter): Promise<PaginatedResult<WorkspacePersonRow>>;
  /** The contacts (User role) searched, filtered, sorted and paged: the Contacts page. */
  findContactsPage(workspaceId: string, filter: ContactDirectoryFilter): Promise<PaginatedResult<WorkspacePersonRow>>;
  /** Everyone, any role or one, searched and paged by name: the public API's member list. */
  findMembersPage(workspaceId: string, filter: MemberDirectoryFilter): Promise<PaginatedResult<WorkspacePersonRow>>;
}
