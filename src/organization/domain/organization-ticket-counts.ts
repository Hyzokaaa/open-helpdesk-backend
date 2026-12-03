import { normalizeReferenceCode } from '../../shared/domain/reference-code';

/** An organization's tickets: those still being worked on, and all of them (discarded ones left out). */
export interface TicketCounts {
  open: number;
  total: number;
}

/** The tickets of each organization of a workspace, by organization id; one with none is left out. */
export interface OrganizationTicketCounts {
  countsByOrganization(workspaceId: string): Promise<Map<string, TicketCounts>>;
}

export const NO_TICKETS: TicketCounts = { open: 0, total: 0 };

/**
 * Whether an organization lacks the code its tickets' references would carry: only when the
 * workspace puts the organization in them, and its code is missing or not a valid one.
 */
export function organizationNeedsReference(reference: string | null | undefined, referencesIncludeOrganization: boolean): boolean {
  return referencesIncludeOrganization && !normalizeReferenceCode(reference);
}
