import { Command } from '../../../shared/domain/command';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { AiSettingsInput, SaveSystemAiSettings } from '../../domain/services/system-ai-settings-save';

interface Props {
  input: AiSettingsInput;
  userId: string;
}

export class SaveSystemAiSettingsCommand implements Command<Props, { id: string }> {
  constructor(
    private readonly save: SaveSystemAiSettings,
    private readonly audit: CreateAuditLogEntry,
  ) {}

  async execute(props: Props): Promise<{ id: string }> {
    const { settings, changes } = await this.save.execute(props.input);
    await this.audit.execute({
      action: AuditAction.SYSTEM_AI_SETTINGS_CONFIGURED,
      entityType: 'system-ai-settings',
      entityId: 'system',
      userId: props.userId,
      workspaceId: null,
      metadata: { provider: settings.provider, model: settings.model, ...changes },
      category: AuditCategory.SYSTEM,
      level: AuditLevel.INFO,
      source: 'ui',
    });
    return { id: settings.getId() };
  }
}
