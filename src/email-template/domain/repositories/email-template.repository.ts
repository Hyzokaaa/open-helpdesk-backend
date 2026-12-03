import { EmailTemplate } from '../entities/email-template';
import { WorkspaceEmailSettings } from '../entities/workspace-email-settings';
import { EmailTemplateKind } from '../email-template-kind';

export interface EmailTemplateRepository {
  /** Every template of the workspace, its own and its addresses'. */
  findByWorkspace(workspaceId: string): Promise<EmailTemplate[]>;
  /** One email's templates, every language: the workspace's (mailboxId null) or an address's. */
  findFor(workspaceId: string, mailboxId: string | null, kind: EmailTemplateKind): Promise<EmailTemplate[]>;
  save(template: EmailTemplate): Promise<void>;
  delete(ids: string[]): Promise<void>;
}

export interface WorkspaceEmailSettingsRepository {
  /** Null when the workspace never set anything. */
  find(workspaceId: string): Promise<WorkspaceEmailSettings | null>;
  save(settings: WorkspaceEmailSettings): Promise<void>;
}
