import { Query } from '../../../shared/domain/query';
import { EntityNotFoundError } from '../../../shared/domain/errors';
import { OrganizationRepository } from '../../domain/repositories/organization.repository';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../workspace/domain/permissions';
import { OrganizationSummary, organizationSummaryOf } from './organization-summary';

interface Props {
  id: string;
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
}

/** One organization of the workspace; an organization of any other workspace is not found. */
export class GetOrganizationQuery implements Query<Props, OrganizationSummary> {
  constructor(
    private readonly organizationRepository: OrganizationRepository,
    private readonly ensurePermission: EnsureWorkspacePermission,
  ) {}

  async execute(props: Props): Promise<OrganizationSummary> {
    await this.ensurePermission.execute({
      workspaceId: props.workspaceId,
      userId: props.userId,
      permission: PERMISSIONS.ORGANIZATION_VIEW,
      isSystemAdmin: props.isSystemAdmin,
    });

    const org = await this.organizationRepository.findById(props.id);
    if (!org || org.workspaceId !== props.workspaceId) throw new EntityNotFoundError('Organization not found');
    return organizationSummaryOf(org);
  }
}
