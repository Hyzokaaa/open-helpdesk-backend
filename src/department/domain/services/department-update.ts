import { EnsureTicketAssignees } from '../../../ticket/domain/services/ticket-ensure-assignees';
import { TicketAssignee, assigneeChanges, normalizeAssignees } from '../../../ticket/domain/ticket-assignees';
import { DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { sameName } from '../../../shared/domain/unique-name';
import { DEPARTMENT_NAME_TAKEN } from './department-create';
import { DepartmentRepository } from '../repositories/department.repository';
import { Department } from '../entities/department';

interface UpdateDepartmentProps {
  id: string;
  /** The workspace of the caller; an item of any other workspace is not found. */
  workspaceId: string;
  name?: string;
  description?: string | null;
  /** Who its new tickets go to; only who is added is checked, so one who can no longer take tickets never blocks a change. Left out, unchanged. */
  newTicketAssignees?: TicketAssignee[];
}

export class UpdateDepartment {
  constructor(
    private readonly repository: DepartmentRepository,
    private readonly ensureAssignees?: EnsureTicketAssignees,
  ) {}

  async execute(props: UpdateDepartmentProps): Promise<Department> {
    const department = await this.repository.findById(props.id);
    if (!department || department.workspaceId !== props.workspaceId) {
      throw new EntityNotFoundError('Department not found');
    }

    if (props.name !== undefined) {
      const others = await this.repository.findByWorkspaceId(props.workspaceId);
      if (others.some((d) => d.getId() !== department.getId() && sameName(d.name, props.name!))) {
        throw new DomainValidationError('A department with this name already exists', DEPARTMENT_NAME_TAKEN);
      }
      department.name = props.name;
    }
    if (props.description !== undefined) department.description = props.description;
    if (props.newTicketAssignees !== undefined) {
      const wanted = normalizeAssignees(props.newTicketAssignees);
      const { added } = assigneeChanges(department.newTicketAssignees, wanted);
      if (this.ensureAssignees) await this.ensureAssignees.execute(props.workspaceId, added);
      department.newTicketAssignees = wanted;
    }

    await this.repository.update(department);
    return department;
  }
}
