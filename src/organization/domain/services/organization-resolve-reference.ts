import { ConflictError, DomainValidationError } from '../../../shared/domain/errors';
import { normalizeReferenceCode } from '../../../shared/domain/reference-code';
import { OrganizationRepository } from '../repositories/organization.repository';

interface ResolveOrganizationReferenceProps {
  workspaceId: string;
  /** As typed; empty or null means the organization has none. */
  reference: string | null;
  /** The organization being edited, which may keep its own reference; absent when creating. */
  organizationId?: string;
}

/**
 * An organization's reference as stored: 1 to 10 letters or digits in upper case, the same rule
 * as the ticket reference prefix, and unique among the workspace's organizations. Null when empty.
 */
export class ResolveOrganizationReference {
  constructor(private readonly repository: OrganizationRepository) {}

  async execute(props: ResolveOrganizationReferenceProps): Promise<string | null> {
    if (props.reference === null || !props.reference.trim()) return null;

    const reference = normalizeReferenceCode(props.reference);
    if (!reference) {
      throw new DomainValidationError('The reference must be 1 to 10 letters or digits', 'organization-reference-invalid');
    }

    const holder = await this.repository.findByReference(props.workspaceId, reference);
    if (holder && holder.getId() !== props.organizationId) {
      throw new ConflictError('Another organization already has this reference', 'organization-reference-taken');
    }
    return reference;
  }
}
