import { Organization } from '../../domain/entities/organization';

/**
 * An organization as integrations see it. Internal notes are left out (they are for the team,
 * never shown to contacts), and so is the logo, whose link would expire.
 */
export interface OrganizationSummary {
  id: string;
  name: string;
  reference: string | null;
  description: string | null;
  domains: string[];
}

export function organizationSummaryOf(org: Organization): OrganizationSummary {
  return {
    id: org.getId(),
    name: org.name,
    reference: org.reference,
    description: org.description,
    domains: org.domains,
  };
}
