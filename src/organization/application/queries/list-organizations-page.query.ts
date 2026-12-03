import { Query } from '../../../shared/domain/query';
import { PaginatedResult } from '../../../shared/domain/paginated-result';
import { normalizeReferenceCode } from '../../../shared/domain/reference-code';
import { OrganizationRepository } from '../../domain/repositories/organization.repository';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../workspace/domain/permissions';
import { OrganizationSummary, organizationSummaryOf } from './organization-summary';

interface Props {
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
  /** Exact, in any case; a term that cannot be a reference matches nothing, an empty one is no filter. */
  reference?: string;
  /** Text the name contains, in any case. */
  search?: string;
  /** An email domain the organization has, in any case. */
  domain?: string;
  page: number;
  limit: number;
}

/** A page of the workspace's organizations, by name, for integrations (the public API). */
export class ListOrganizationsPageQuery implements Query<Props, PaginatedResult<OrganizationSummary>> {
  constructor(
    private readonly organizationRepository: OrganizationRepository,
    private readonly ensurePermission: EnsureWorkspacePermission,
  ) {}

  async execute(props: Props): Promise<PaginatedResult<OrganizationSummary>> {
    await this.ensurePermission.execute({
      workspaceId: props.workspaceId,
      userId: props.userId,
      permission: PERMISSIONS.ORGANIZATION_VIEW,
      isSystemAdmin: props.isSystemAdmin,
    });

    const reference = props.reference?.trim() ? normalizeReferenceCode(props.reference) : undefined;
    if (reference === null) return { items: [], total: 0, page: props.page, limit: props.limit };

    const result = await this.organizationRepository.findPage(
      props.workspaceId,
      {
        reference,
        search: props.search?.trim() || undefined,
        domain: props.domain?.trim().toLowerCase() || undefined,
      },
      props.page,
      props.limit,
    );
    return { ...result, items: result.items.map(organizationSummaryOf) };
  }
}
