import { WorkspaceMember } from '../../src/workspace/domain/entities/workspace-member';
import { AccountStaffMembership, AccountWorkspaceStaff, STAFF_ROLES, WorkspaceMemberCounts, WorkspacePersonEntry } from '../../src/workspace/domain/workspace-people';
import { WorkspaceMemberRepository } from '../../src/workspace/domain/repositories/workspace-member.repository';
import { WorkspaceRole } from '../../src/workspace/domain/enums/workspace-role.enum';
import { PaginatedResult } from '../../src/shared/domain/paginated-result';
import {
  ContactDirectoryFilter, ContactDirectoryOrigin, ContactDirectorySortField, MemberDirectoryFilter,
  StaffDirectoryFilter, StaffDirectorySortField, StaffDirectoryStatus, WorkspacePersonRow,
} from '../../src/workspace/domain/workspace-people-directory';

type MockPerson = {
  firstName: string; lastName: string; email: string; avatarKey?: string | null;
  autoCreated?: boolean; organizationName?: string | null;
};

const nameOf = (row: WorkspacePersonRow) => `${row.firstName} ${row.lastName}`.trim().toLowerCase();

/** Sorted like the database: by the key, then by name; then the page asked for. */
function pageOf(
  rows: WorkspacePersonRow[],
  key: (row: WorkspacePersonRow) => string | number,
  page: { sortOrder: 'asc' | 'desc'; page: number; limit: number },
): PaginatedResult<WorkspacePersonRow> {
  const dir = page.sortOrder === 'asc' ? 1 : -1;
  const sorted = [...rows].sort((a, b) => {
    const ka = key(a), kb = key(b);
    if (ka !== kb) return (ka < kb ? -1 : 1) * dir;
    return nameOf(a).localeCompare(nameOf(b));
  });
  const start = (page.page - 1) * page.limit;
  return { items: sorted.slice(start, start + page.limit), total: rows.length, page: page.page, limit: page.limit };
}

export class MockWorkspaceMemberRepository implements WorkspaceMemberRepository {
  /** Names for lookups and directories, which in the database come from users and organizations. */
  people = new Map<string, MockPerson>();

  setPerson(userId: string, person: MockPerson): void {
    this.people.set(userId, person);
  }

  async findStaffPage(workspaceId: string, filter: StaffDirectoryFilter): Promise<PaginatedResult<WorkspacePersonRow>> {
    const rows = (await this.rowsOf(workspaceId, filter.search)).filter(({ member }) =>
      (filter.role ? member.role === filter.role : STAFF_ROLES.includes(member.role))
      && (filter.status === StaffDirectoryStatus.ALL || member.suspended === (filter.status === StaffDirectoryStatus.SUSPENDED)));
    const rank = (r: WorkspaceRole) => STAFF_ROLES.indexOf(r);
    const keys: Record<StaffDirectorySortField, (row: WorkspacePersonRow) => string | number> = {
      [StaffDirectorySortField.NAME]: (row) => nameOf(row),
      [StaffDirectorySortField.EMAIL]: (row) => row.email.toLowerCase(),
      [StaffDirectorySortField.ROLE]: (row) => rank(row.member.role),
      [StaffDirectorySortField.JOINED_AT]: (row) => this.members.indexOf(row.member),
    };
    return pageOf(rows, keys[filter.sortBy], filter);
  }

  async findContactsPage(workspaceId: string, filter: ContactDirectoryFilter): Promise<PaginatedResult<WorkspacePersonRow>> {
    const rows = (await this.rowsOf(workspaceId, filter.search)).filter((row) =>
      row.member.role === WorkspaceRole.USER
      && (!filter.organizationId || row.member.organizationId === filter.organizationId)
      && (filter.origin === ContactDirectoryOrigin.ALL || row.autoCreated === (filter.origin === ContactDirectoryOrigin.EMAIL))
      && (!filter.emailsStopped || row.member.emailsDisabled));
    const keys: Record<ContactDirectorySortField, (row: WorkspacePersonRow) => string | number> = {
      [ContactDirectorySortField.NAME]: (row) => nameOf(row),
      [ContactDirectorySortField.EMAIL]: (row) => row.email.toLowerCase(),
      [ContactDirectorySortField.ORGANIZATION]: (row) => row.organizationName?.toLowerCase() ?? '￿',
      [ContactDirectorySortField.ORIGIN]: (row) => (row.autoCreated ? 1 : 0),
      [ContactDirectorySortField.JOINED_AT]: (row) => this.members.indexOf(row.member),
    };
    return pageOf(rows, keys[filter.sortBy], filter);
  }

  async findMembersPage(workspaceId: string, filter: MemberDirectoryFilter): Promise<PaginatedResult<WorkspacePersonRow>> {
    const rows = (await this.rowsOf(workspaceId, filter.search)).filter((row) => !filter.role || row.member.role === filter.role);
    return pageOf(rows, nameOf, { sortOrder: 'asc', page: filter.page, limit: filter.limit });
  }

  private async rowsOf(workspaceId: string, search?: string): Promise<WorkspacePersonRow[]> {
    const text = search?.trim().toLowerCase() ?? '';
    return (await this.findByWorkspaceId(workspaceId))
      .map((member) => {
        const p = this.people.get(member.userId) ?? { firstName: member.userId, lastName: '', email: `${member.userId}@example.test` };
        return {
          member, firstName: p.firstName, lastName: p.lastName, email: p.email, avatarKey: p.avatarKey ?? null,
          autoCreated: p.autoCreated ?? false, organizationName: p.organizationName ?? null, joinedAt: null,
        };
      })
      .filter((row) => !text || `${row.firstName} ${row.lastName}`.toLowerCase().includes(text) || row.email.toLowerCase().includes(text));
  }

  async lookupStaff(workspaceId: string, search: string, limit: number): Promise<WorkspacePersonEntry[]> {
    const text = search.trim().toLowerCase();
    return (await this.findByWorkspaceId(workspaceId))
      .filter((m) => STAFF_ROLES.includes(m.role) && !m.suspended)
      .map((m) => ({ m, p: this.people.get(m.userId) ?? { firstName: m.userId, lastName: '', email: `${m.userId}@example.test` } }))
      .filter(({ p }) => !text || `${p.firstName} ${p.lastName} ${p.email}`.toLowerCase().includes(text))
      .sort((a, b) => `${a.p.firstName} ${a.p.lastName}`.localeCompare(`${b.p.firstName} ${b.p.lastName}`))
      .slice(0, limit)
      .map(({ m, p }) => ({ userId: m.userId, firstName: p.firstName, lastName: p.lastName, email: p.email, role: m.role, avatarKey: p.avatarKey ?? null }));
  }

  async lookupPeople(workspaceId: string, search: string, limit: number): Promise<WorkspacePersonEntry[]> {
    const text = search.trim().toLowerCase();
    const entries = (await this.findByWorkspaceId(workspaceId)).map((m) => this.entryOf(m));
    const starts = (e: WorkspacePersonEntry) => (`${e.firstName} ${e.lastName}`.toLowerCase().startsWith(text) || e.email.toLowerCase().startsWith(text) ? 0 : 1);
    return entries
      .filter((e) => !text || `${e.firstName} ${e.lastName} ${e.email}`.toLowerCase().includes(text))
      .sort((a, b) => (a.role === WorkspaceRole.USER ? 0 : 1) - (b.role === WorkspaceRole.USER ? 0 : 1)
        || starts(a) - starts(b)
        || `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`))
      .slice(0, limit);
  }

  async lookupOrganizationContacts(workspaceId: string, organizationId: string, search: string, limit: number): Promise<WorkspacePersonEntry[]> {
    const text = search.trim().toLowerCase();
    return (await this.findByWorkspaceId(workspaceId))
      .filter((m) => m.role === WorkspaceRole.USER && !m.suspended && m.organizationId === organizationId)
      .map((m) => this.entryOf(m))
      .filter((e) => !text || `${e.firstName} ${e.lastName} ${e.email}`.toLowerCase().includes(text))
      .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`))
      .slice(0, limit);
  }

  async findPeople(workspaceId: string, userIds: string[]): Promise<WorkspacePersonEntry[]> {
    return (await this.findByWorkspaceId(workspaceId)).filter((m) => userIds.includes(m.userId)).map((m) => this.entryOf(m));
  }

  async findPersonByEmail(workspaceId: string, email: string): Promise<WorkspacePersonEntry | null> {
    const wanted = email.trim().toLowerCase();
    return (await this.findByWorkspaceId(workspaceId)).map((m) => this.entryOf(m)).find((e) => e.email.toLowerCase() === wanted) ?? null;
  }

  private entryOf(m: WorkspaceMember): WorkspacePersonEntry {
    const p = this.people.get(m.userId) ?? { firstName: m.userId, lastName: '', email: `${m.userId}@example.test` };
    return { userId: m.userId, firstName: p.firstName, lastName: p.lastName, email: p.email, role: m.role, avatarKey: p.avatarKey ?? null };
  }

  private members: WorkspaceMember[] = [];
  /** Which account each workspace belongs to, and which are deleted: in the database that is the workspaces table. */
  private workspaceAccounts = new Map<string, { accountId: string; deleted: boolean; suspended: boolean }>();

  setWorkspaceAccount(workspaceId: string, accountId: string, deleted = false, suspended = false): void {
    this.workspaceAccounts.set(workspaceId, { accountId, deleted, suspended });
  }

  /** People whose account is deactivated: in the database that is the users table. */
  private deactivatedUsers = new Set<string>();

  setUserActive(userId: string, active: boolean): void {
    if (active) this.deactivatedUsers.delete(userId);
    else this.deactivatedUsers.add(userId);
  }

  async findStaffOfAccount(accountId: string): Promise<AccountStaffMembership[]> {
    return this.members
      .filter((m) => {
        const ws = this.workspaceAccounts.get(m.workspaceId);
        return ws?.accountId === accountId && !ws.deleted && STAFF_ROLES.includes(m.role);
      })
      .map((m) => ({
        userId: m.userId, workspaceId: m.workspaceId, role: m.role,
        memberSuspended: m.suspended === true, workspaceSuspended: this.workspaceAccounts.get(m.workspaceId)?.suspended === true,
      }));
  }

  async findActiveStaffByWorkspace(accountId: string): Promise<AccountWorkspaceStaff[]> {
    return [...this.workspaceAccounts]
      .filter(([, ws]) => ws.accountId === accountId && !ws.deleted && !ws.suspended)
      .map(([workspaceId]) => ({
        workspaceId,
        workspaceName: workspaceId,
        activeStaff: this.members.filter((m) => m.workspaceId === workspaceId && STAFF_ROLES.includes(m.role) && !m.suspended && !this.deactivatedUsers.has(m.userId)).length,
      }));
  }

  async countActiveStaff(workspaceId: string): Promise<number> {
    return this.members.filter((m) => m.workspaceId === workspaceId && STAFF_ROLES.includes(m.role) && !m.suspended && !this.deactivatedUsers.has(m.userId)).length;
  }

  async create(member: WorkspaceMember): Promise<void> {
    this.members.push(member);
  }

  async findByWorkspaceId(workspaceId: string): Promise<WorkspaceMember[]> {
    return this.members.filter((m) => m.workspaceId === workspaceId);
  }

  async findByUserId(userId: string): Promise<WorkspaceMember[]> {
    return this.members.filter((m) => m.userId === userId);
  }

  async findByWorkspaceAndUser(workspaceId: string, userId: string): Promise<WorkspaceMember | null> {
    return this.members.find((m) => m.workspaceId === workspaceId && m.userId === userId) ?? null;
  }

  async findByWorkspaceAndUsers(workspaceId: string, userIds: string[]): Promise<WorkspaceMember[]> {
    return this.members.filter((m) => m.workspaceId === workspaceId && userIds.includes(m.userId));
  }

  async update(member: WorkspaceMember): Promise<void> {
    const index = this.members.findIndex((m) => m.getId() === member.getId());
    if (index >= 0) this.members[index] = member;
  }

  async delete(id: string): Promise<void> {
    this.members = this.members.filter((m) => m.getId() !== id);
  }

  async findByWorkspaceIdOrderByCreatedAt(workspaceId: string): Promise<WorkspaceMember[]> {
    return this.members.filter((m) => m.workspaceId === workspaceId);
  }

  async countByRole(workspaceId: string): Promise<WorkspaceMemberCounts> {
    const counts = Object.fromEntries(Object.values(WorkspaceRole).map((role) => [role, 0])) as WorkspaceMemberCounts;
    for (const m of await this.findByWorkspaceId(workspaceId)) counts[m.role] += 1;
    return counts;
  }

  async findByOrganizationId(organizationId: string): Promise<WorkspaceMember[]> {
    return this.members.filter((m) => m.organizationId === organizationId);
  }

  seed(member: WorkspaceMember): void {
    this.members.push(member);
  }
}
