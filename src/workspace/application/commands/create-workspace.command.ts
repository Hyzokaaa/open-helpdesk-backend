import { Command } from '../../../shared/domain/command';
import { CreateWorkspace } from '../../domain/services/workspace-create';
import { AddWorkspaceMember } from '../../domain/services/workspace-add-member';
import { EnsureCanCreateWorkspace } from '../../domain/services/workspace-ensure-can-create';
import { WorkspaceRole } from '../../domain/enums/workspace-role.enum';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { SeedDefaultCategories } from '../../../project/domain/services/ticket-category-seed';
import { SeedDefaultTicketStatuses } from '../../../ticket-status/domain/services/ticket-status-seed';

interface Props {
  name: string;
  description: string;
  creatorUserId: string;
  creatorIsSystemAdmin: boolean;
  accountId?: string;
  /** The language picked while creating it, else the creator's, which emails to people without an account yet start from */
  defaultLanguage?: string | null;
  /** Whether defaultLanguage was picked rather than taken from the creator */
  defaultLanguageChosen?: boolean;
}

export interface CreateWorkspaceResponse {
  id: string;
  name: string;
  slug: string;
}

export class CreateWorkspaceCommand implements Command<Props, CreateWorkspaceResponse> {
  constructor(
    private readonly createWorkspace: CreateWorkspace,
    private readonly ensureCanCreate: EnsureCanCreateWorkspace,
    private readonly addMember: AddWorkspaceMember,
    private readonly createAuditLog: CreateAuditLogEntry,
    private readonly seedCategories?: SeedDefaultCategories,
    private readonly seedTicketStatuses?: SeedDefaultTicketStatuses,
  ) {}

  async execute(props: Props): Promise<CreateWorkspaceResponse> {
    await this.ensureCanCreate.execute({ isSystemAdmin: props.creatorIsSystemAdmin });

    const workspace = await this.createWorkspace.execute({
      name: props.name,
      description: props.description,
      accountId: props.accountId,
      defaultLanguage: props.defaultLanguage,
      defaultLanguageChosen: props.defaultLanguageChosen,
    });

    await this.addMember.execute({
      workspaceId: workspace.getId(),
      userId: props.creatorUserId,
      role: WorkspaceRole.ADMIN,
    });

    if (this.seedCategories) {
      await this.seedCategories.execute(workspace.getId(), workspace.defaultLanguage);
    }

    if (this.seedTicketStatuses) {
      await this.seedTicketStatuses.execute(workspace.getId());
    }

    await this.createAuditLog.execute({
      action: AuditAction.WORKSPACE_CREATED,
      entityType: 'workspace',
      entityId: workspace.getId(),
      userId: props.creatorUserId,
      workspaceId: workspace.getId(),
      metadata: { name: workspace.name, slug: workspace.slug },
      category: AuditCategory.WORKSPACE,
      level: AuditLevel.INFO,
      source: 'ui',
    });

    return { id: workspace.getId(), name: workspace.name, slug: workspace.slug };
  }
}
