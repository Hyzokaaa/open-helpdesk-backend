import { Command } from '../../../shared/domain/command';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { SystemAiSettingsRepository } from '../../domain/repositories/system-ai-settings.repository';

/** Turns AI off for the installation: the features disappear until a provider is set again. */
export class DeleteSystemAiSettingsCommand implements Command<{ userId: string }, void> {
  constructor(
    private readonly repository: SystemAiSettingsRepository,
    private readonly audit: CreateAuditLogEntry,
  ) {}

  async execute(props: { userId: string }): Promise<void> {
    const existing = await this.repository.find();
    if (!existing) return;
    await this.repository.delete();
    await this.audit.execute({
      action: AuditAction.SYSTEM_AI_SETTINGS_DELETED,
      entityType: 'system-ai-settings',
      entityId: 'system',
      userId: props.userId,
      workspaceId: null,
      metadata: { provider: existing.provider, model: existing.model },
      category: AuditCategory.SYSTEM,
      level: AuditLevel.WARNING,
      source: 'ui',
    });
  }
}
