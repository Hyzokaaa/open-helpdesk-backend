import { EntityNotFoundError } from '../../../shared/domain/errors';
import { OrganizationRepository } from '../repositories/organization.repository';
import { Organization } from '../entities/organization';
import { ResolveOrganizationReference } from './organization-resolve-reference';

interface UpdateOrganizationProps {
  id: string;
  /** The workspace of the caller; an item of any other workspace is not found. */
  workspaceId: string;
  name?: string;
  description?: string | null;
  notes?: string | null;
  domains?: string[];
  /** Empty or null removes it. */
  reference?: string | null;
}

export class UpdateOrganization {
  constructor(private readonly repository: OrganizationRepository) {}

  async execute(props: UpdateOrganizationProps): Promise<Organization> {
    const org = await this.repository.findById(props.id);
    if (!org || org.workspaceId !== props.workspaceId) throw new EntityNotFoundError('Organization not found');

    if (props.name !== undefined) org.name = props.name;
    if (props.description !== undefined) org.description = props.description;
    if (props.notes !== undefined) org.notes = props.notes;
    if (props.domains !== undefined) {
      org.domains = props.domains.map((d) => d.toLowerCase().trim()).filter(Boolean);
    }
    // Tickets keep the reference they were created with: a new one here only reaches new tickets
    if (props.reference !== undefined) {
      org.reference = await new ResolveOrganizationReference(this.repository).execute({
        workspaceId: org.workspaceId,
        reference: props.reference,
        organizationId: org.getId(),
      });
    }

    await this.repository.update(org);
    return org;
  }
}
