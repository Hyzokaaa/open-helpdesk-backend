import { PaginatedResult } from '../../../shared/domain/paginated-result';
import { Organization } from '../entities/organization';

/** Filters of a page of organizations; every one given must match. */
export interface OrganizationFilters {
  /** The reference as stored (upper case). */
  reference?: string;
  /** Text the name contains, in any case. */
  search?: string;
  /** An email domain the organization has, lower case. */
  domain?: string;
}

export interface OrganizationRepository {
  create(org: Organization): Promise<void>;
  findById(id: string): Promise<Organization | null>;
  findByWorkspaceId(workspaceId: string): Promise<Organization[]>;
  /** A page of a workspace's organizations, by name. */
  findPage(workspaceId: string, filters: OrganizationFilters, page: number, limit: number): Promise<PaginatedResult<Organization>>;
  findByDomainAndWorkspace(domain: string, workspaceId: string): Promise<Organization | null>;
  /** The organization of a workspace with this reference as stored (upper case), or null. */
  findByReference(workspaceId: string, reference: string): Promise<Organization | null>;
  update(org: Organization): Promise<void>;
  softDelete(id: string): Promise<void>;
}
