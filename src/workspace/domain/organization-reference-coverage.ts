/** One organization of a workspace as ticket references see it: its code and how many tickets it has. */
export interface OrganizationReferenceRow {
  reference: string | null;
  tickets: number;
}

/** The organizations of a workspace (deleted ones left out), with their code and their tickets. */
export interface OrganizationReferenceCoverage {
  organizationsOf(workspaceId: string): Promise<OrganizationReferenceRow[]>;
}
