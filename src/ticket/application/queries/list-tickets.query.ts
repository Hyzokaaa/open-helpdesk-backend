import { Query } from '../../../shared/domain/query';
import { SummarizeUsersWithPhoto, UserSummaryWithPhoto } from '../../../user/domain/services/user-summarize-with-photo';
import { PaginatedResult } from '../../../shared/domain/paginated-result';
import { EnsureWorkspacePermission } from '../../../workspace/domain/services/workspace-ensure-permission';
import { PERMISSIONS, hasPermission } from '../../../workspace/domain/permissions';
import { WorkspaceRole } from '../../../workspace/domain/enums/workspace-role.enum';
import {
  TicketFilters,
  TicketRepository,
} from '../../domain/repositories/ticket.repository';
import { ticketReferenceOf } from '../../domain/ticket-reference';
import { TicketReferenceFormats } from '../../domain/services/ticket-reference-formats';
import { FindOrganizationByReference } from '../../../organization/domain/services/organization-find-by-reference';

interface Props {
  workspaceId: string;
  userId: string;
  isSystemAdmin: boolean;
  filters: TicketFilters;
  /**
   * Only the tickets of the workspace's organization with this reference, in any case. A reference
   * no organization has, or one outside the organizationIds filter, matches no ticket; empty is no filter.
   */
  organizationReference?: string;
  page: number;
  limit: number;
}

export interface TicketListItem {
  id: string;
  name: string;
  priority: string;
  status: string;
  /** The workspace status; status is its behaviour. */
  statusId: string;
  categoryId: string | null;
  projectId: string | null;
  reporterId: string;
  assigneeId: string | null;
  ticketNumber: string;
  createdAt: Date | null;
  /** When a person last acted on it (opened, answered, edited, moved…). */
  lastActivityAt: Date | null;
  tagIds: string[];
  customFields: Record<string, unknown>;
  departmentId: string | null;
  organizationId: string | null;
  firstResponseBreached: boolean;
  resolutionBreached: boolean;
  /** How many times it was reopened. */
  reopenCount: number;
  /** Name and photo of the assignee, for the team (the board shows them without loading every member). */
  assignee?: UserSummaryWithPhoto | null;
}

export class ListTicketsQuery
  implements Query<Props, PaginatedResult<TicketListItem>>
{
  constructor(
    private readonly repository: TicketRepository,
    private readonly ensurePermission: EnsureWorkspacePermission,
    private readonly referenceFormats?: TicketReferenceFormats,
    private readonly findOrganization?: FindOrganizationByReference,
    private readonly summarizeAssignees?: SummarizeUsersWithPhoto,
  ) {}

  async execute(props: Props): Promise<PaginatedResult<TicketListItem>> {
    const ctx = await this.ensurePermission.execute({
      workspaceId: props.workspaceId,
      userId: props.userId,
      anyOf: [PERMISSIONS.TICKET_VIEW, PERMISSIONS.TICKET_VIEW_OWN],
      isSystemAdmin: props.isSystemAdmin,
    });

    const filters = { ...props.filters };
    if (props.organizationReference?.trim()) {
      const organization = this.findOrganization
        ? await this.findOrganization.execute(props.workspaceId, props.organizationReference)
        : null;
      const outside = organization && filters.organizationIds && !filters.organizationIds.includes(organization.getId());
      if (!organization || outside) return { items: [], total: 0, page: props.page, limit: props.limit };
      filters.organizationIds = [organization.getId()];
    }
    // A search term is matched against stored references (as typed and with the workspace prefix)
    // and read as a reference of the workspace's current format
    if (filters.search && this.referenceFormats) {
      filters.ticketNumber = await this.referenceFormats.parse(props.workspaceId, filters.search);
      filters.referenceCandidates = await this.referenceFormats.candidates(props.workspaceId, filters.search);
    }
    if (!hasPermission(ctx.role, PERMISSIONS.TICKET_VIEW)) {
      if (hasPermission(ctx.role, PERMISSIONS.TICKET_CREATE) && ctx.role !== WorkspaceRole.USER) {
        filters.agentUserId = props.userId;
      } else {
        filters.reporterId = props.userId;
      }
    }

    const result = await this.repository.findAll(
      props.workspaceId,
      filters,
      props.page,
      props.limit,
    );

    // One lookup for the page, and only for the team: a customer's list does not show who works on it
    const assignees = this.summarizeAssignees && ctx.role !== WorkspaceRole.USER
      ? await this.summarizeAssignees.execute(result.items.map((ticket) => ticket.assigneeId))
      : null;

    return {
      items: result.items.map((ticket) => ({
        id: ticket.getId(),
        name: ticket.name,
        priority: ticket.priority,
        status: ticket.status,
        statusId: ticket.statusId,
        categoryId: ticket.categoryId,
        projectId: ticket.projectId,
        reporterId: ticket.reporterId,
        assigneeId: ticket.assigneeId,
        ticketNumber: ticketReferenceOf(ticket),
        createdAt: ticket.createdAt,
        lastActivityAt: ticket.lastActivityAt ?? ticket.createdAt,
        tagIds: ticket.tagIds,
        customFields: ticket.customFields,
        departmentId: ticket.departmentId,
        organizationId: ticket.organizationId,
        firstResponseBreached: ticket.firstResponseBreached,
        resolutionBreached: ticket.resolutionBreached,
        reopenCount: ticket.reopenCount,
        ...(assignees && { assignee: ticket.assigneeId ? assignees.get(ticket.assigneeId) ?? null : null }),
      })),
      total: result.total,
      page: result.page,
      limit: result.limit,
    };
  }
}
