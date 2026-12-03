import { Organization } from '../../src/organization/domain/entities/organization';
import { OrganizationFilters, OrganizationRepository } from '../../src/organization/domain/repositories/organization.repository';
import { PaginatedResult } from '../../src/shared/domain/paginated-result';

export class MockOrganizationRepository implements OrganizationRepository {
  organizations: Organization[] = [];

  async create(org: Organization): Promise<void> {
    this.organizations.push(org);
  }

  async findById(id: string): Promise<Organization | null> {
    return this.organizations.find((o) => o.getId() === id) ?? null;
  }

  async findByWorkspaceId(workspaceId: string): Promise<Organization[]> {
    return this.organizations.filter((o) => o.workspaceId === workspaceId);
  }

  async findPage(workspaceId: string, filters: OrganizationFilters, page: number, limit: number): Promise<PaginatedResult<Organization>> {
    const matching = this.organizations
      .filter((o) => o.workspaceId === workspaceId)
      .filter((o) => !filters.reference || o.reference === filters.reference)
      .filter((o) => !filters.search || o.name.toLowerCase().includes(filters.search.toLowerCase()))
      .filter((o) => !filters.domain || o.domains.includes(filters.domain))
      .sort((a, b) => a.name.localeCompare(b.name));
    return { items: matching.slice((page - 1) * limit, page * limit), total: matching.length, page, limit };
  }

  async findByDomainAndWorkspace(domain: string, workspaceId: string): Promise<Organization | null> {
    return this.organizations.find((o) => o.workspaceId === workspaceId && o.domains.includes(domain)) ?? null;
  }

  async findByReference(workspaceId: string, reference: string): Promise<Organization | null> {
    return this.organizations.find((o) => o.workspaceId === workspaceId && o.reference === reference) ?? null;
  }

  async update(org: Organization): Promise<void> {
    const i = this.organizations.findIndex((o) => o.getId() === org.getId());
    if (i >= 0) this.organizations[i] = org;
  }

  async softDelete(id: string): Promise<void> {
    this.organizations = this.organizations.filter((o) => o.getId() !== id);
  }
}
