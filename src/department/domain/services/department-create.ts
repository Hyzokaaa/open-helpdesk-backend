import { TicketAssignee } from '../../../ticket/domain/ticket-assignees';
import { EnsureTicketAssignees } from '../../../ticket/domain/services/ticket-ensure-assignees';
import { IdGenerator } from '../../../shared/domain/id-generator';
import { DomainValidationError } from '../../../shared/domain/errors';
import { sameName } from '../../../shared/domain/unique-name';
import { Department } from '../entities/department';
import { DepartmentRepository } from '../repositories/department.repository';

interface CreateDepartmentProps {
  name: string;
  description: string | null;
  workspaceId: string;
  /** Who its new tickets go to (agents and teams); none leaves them in the queue. */
  newTicketAssignees?: TicketAssignee[];
}

/** Two departments of a workspace never share a name: customers and agents pick them by it. */
export const DEPARTMENT_NAME_TAKEN = 'department-name-taken';

export class CreateDepartment {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: DepartmentRepository,
    /** Checks who its new tickets may go to. */
    private readonly ensureAssignees?: EnsureTicketAssignees,
  ) {}

  async execute(props: CreateDepartmentProps): Promise<Department> {
    const others = await this.repository.findByWorkspaceId(props.workspaceId);
    if (others.some((d) => sameName(d.name, props.name))) {
      throw new DomainValidationError('A department with this name already exists', DEPARTMENT_NAME_TAKEN);
    }
    const newTicketAssignees = props.newTicketAssignees?.length && this.ensureAssignees
      ? await this.ensureAssignees.execute(props.workspaceId, props.newTicketAssignees)
      : [];
    const department = new Department({
      id: this.idGenerator.create(),
      name: props.name,
      description: props.description,
      workspaceId: props.workspaceId,
      newTicketAssignees,
    });

    await this.repository.create(department);
    return department;
  }
}
