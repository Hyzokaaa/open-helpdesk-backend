import { Query } from '../../../shared/domain/query';
import { DepartmentRepository } from '../../domain/repositories/department.repository';
import { DepartmentMemberRepository } from '../../domain/repositories/department-member.repository';
import { SummarizeUsersWithPhoto } from '../../../user/domain/services/user-summarize-with-photo';
import { WorkspaceMemberRepository } from '../../../workspace/domain/repositories/workspace-member.repository';
import { WorkspaceRole } from '../../../workspace/domain/enums/workspace-role.enum';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../workspace/domain/permissions';

interface Props {
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
}

export interface DepartmentAgent {
  userId: string;
  firstName: string;
  lastName: string;
  /** Signed link to the profile photo; null for the generated avatar. */
  avatarUrl: string | null;
  /** Their role in the workspace now; null when they left it. */
  role: WorkspaceRole | null;
}

export interface DepartmentListItem {
  id: string;
  name: string;
  description: string | null;
  memberCount: number;
  /** Its agents, for the avatars in the list and the picker's chips; present when the query can read users. */
  members?: DepartmentAgent[];
  /** Whether the caller is one of its agents ("My departments"). */
  isMember: boolean;
}

/** What the list needs to name the agents: their names and photos, and their role in the workspace. */
export interface DepartmentAgentReaders {
  summarize: SummarizeUsersWithPhoto;
  workspaceMembers: WorkspaceMemberRepository;
}

export class ListDepartmentsQuery implements Query<Props, DepartmentListItem[]> {
  constructor(
    private readonly departmentRepository: DepartmentRepository,
    private readonly memberRepository: DepartmentMemberRepository,
    private readonly ensurePermission: EnsureWorkspacePermission,
    private readonly agents?: DepartmentAgentReaders,
  ) {}

  async execute(props: Props): Promise<DepartmentListItem[]> {
    await this.ensurePermission.execute({
      workspaceId: props.workspaceId,
      userId: props.userId,
      permission: PERMISSIONS.DEPARTMENT_VIEW,
      isSystemAdmin: props.isSystemAdmin,
    });

    const departments = await this.departmentRepository.findByWorkspaceId(props.workspaceId);
    const membersOf = await Promise.all(departments.map((dept) => this.memberRepository.findByDepartmentId(dept.getId())));

    // Everyone named in any department, read once: names and photos, and their role here
    const ids = [...new Set(membersOf.flat().map((m) => m.userId))];
    const people = this.agents ? await this.agents.summarize.execute(ids) : new Map();
    const roles = this.agents
      ? new Map((await this.agents.workspaceMembers.findByWorkspaceAndUsers(props.workspaceId, ids)).map((m) => [m.userId, m.role]))
      : new Map<string, WorkspaceRole>();

    return departments.map((dept, i) => {
      const members = membersOf[i];
      const item: DepartmentListItem = {
        id: dept.getId(),
        name: dept.name,
        description: dept.description,
        memberCount: members.length,
        isMember: members.some((m) => m.userId === props.userId),
      };
      if (this.agents) {
        item.members = members.flatMap((m) => {
          const person = people.get(m.userId);
          return person
            ? [{ userId: m.userId, firstName: person.firstName, lastName: person.lastName, avatarUrl: person.avatarUrl, role: roles.get(m.userId) ?? null }]
            : [];
        });
      }
      return item;
    });
  }
}
