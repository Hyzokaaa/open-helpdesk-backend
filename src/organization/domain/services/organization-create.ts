import { IdGenerator } from '../../../shared/domain/id-generator';
import { Organization } from '../entities/organization';
import { OrganizationRepository } from '../repositories/organization.repository';
import { ResolveOrganizationReference } from './organization-resolve-reference';

interface CreateOrganizationProps {
  name: string;
  description: string | null;
  /** Internal notes, never shown to contacts. */
  notes?: string | null;
  domains: string[];
  /** Optional short code; empty or absent means none. */
  reference?: string | null;
  workspaceId: string;
}

export class CreateOrganization {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: OrganizationRepository,
  ) {}

  async execute(props: CreateOrganizationProps): Promise<Organization> {
    const reference = await new ResolveOrganizationReference(this.repository).execute({
      workspaceId: props.workspaceId,
      reference: props.reference ?? null,
    });

    const org = new Organization({
      id: this.idGenerator.create(),
      name: props.name,
      description: props.description,
      notes: props.notes ?? null,
      logo: null,
      icon: null,
      domains: props.domains.map((d) => d.toLowerCase().trim()).filter(Boolean),
      reference,
      workspaceId: props.workspaceId,
    });

    await this.repository.create(org);
    return org;
  }
}
