import { normalizeReferenceCode } from '../../../shared/domain/reference-code';
import { Organization } from '../entities/organization';
import { OrganizationRepository } from '../repositories/organization.repository';

/**
 * The organization of a workspace with a reference as someone typed it, in any case. Null when
 * there is none, also when the term cannot be a reference: looking one up never fails.
 */
export class FindOrganizationByReference {
  constructor(private readonly repository: OrganizationRepository) {}

  async execute(workspaceId: string, term: string): Promise<Organization | null> {
    const reference = normalizeReferenceCode(term);
    return reference ? this.repository.findByReference(workspaceId, reference) : null;
  }
}
