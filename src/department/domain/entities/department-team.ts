import { Id } from '../../../shared/domain/id';

interface Props {
  id: string;
  departmentId: string;
  teamId: string;
}

/** A team that is part of a department: its agents count as the department's. */
export class DepartmentTeam {
  readonly id: Id;
  departmentId: string;
  teamId: string;

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.departmentId = props.departmentId;
    this.teamId = props.teamId;
  }

  getId(): string {
    return this.id.get();
  }
}
