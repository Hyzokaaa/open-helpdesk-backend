import { Query } from '../../../shared/domain/query';
import { OrganizationRepository } from '../../domain/repositories/organization.repository';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS } from '../../../workspace/domain/permissions';
import { FindOrganizationByReference } from '../../domain/services/organization-find-by-reference';

interface Props {
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
  /** Only the organization with this reference, in any case; none when it is not a valid one. */
  reference?: string;
}

export interface OrganizationListItem {
  id: string;
  name: string;
  description: string | null;
  domains: string[];
  reference: string | null;
  logo: string | null;
  icon: string | null;
}

export class ListOrganizationsQuery implements Query<Props, OrganizationListItem[]> {
  constructor(
    private readonly organizationRepository: OrganizationRepository,
    private readonly ensurePermission: EnsureWorkspacePermission,
  ) {}

  async execute(props: Props): Promise<OrganizationListItem[]> {
    await this.ensurePermission.execute({
      workspaceId: props.workspaceId,
      userId: props.userId,
      permission: PERMISSIONS.ORGANIZATION_VIEW,
      isSystemAdmin: props.isSystemAdmin,
    });

    const byReference = props.reference?.trim()
      ? await new FindOrganizationByReference(this.organizationRepository).execute(props.workspaceId, props.reference)
      : undefined;
    const orgs = byReference !== undefined
      ? (byReference ? [byReference] : [])
      : await this.organizationRepository.findByWorkspaceId(props.workspaceId);
    return orgs.map((org) => ({
      id: org.getId(),
      name: org.name,
      description: org.description,
      notes: org.notes,
      domains: org.domains,
      reference: org.reference,
      logo: org.logo,
      icon: org.icon,
    }));
  }
}
