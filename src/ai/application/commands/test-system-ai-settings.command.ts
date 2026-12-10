import { Command } from '../../../shared/domain/command';
import { CreateAuditLogEntry } from '../../../audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../audit-log/domain/enums/audit-action.enum';
import { AuditCategory } from '../../../audit-log/domain/enums/audit-category.enum';
import { AuditLevel } from '../../../audit-log/domain/enums/audit-level.enum';
import { AI_PROVIDER_PROFILES } from '../../domain/ai-provider-catalogue';
import { SystemAiSettingsRepository } from '../../domain/repositories/system-ai-settings.repository';
import { AiConnectionTestResult, TestAiConnection } from '../../domain/services/ai-connection-test';
import { aiKeyForRequest } from '../../domain/services/ai-key-owner';
import { AiSettingsInput, checkAiSettingsInput } from '../../domain/services/system-ai-settings-save';

interface Props {
  input: AiSettingsInput;
  userId: string;
}

/**
 * Tries the settings on screen, saved or not. The saved key is only used with the provider and
 * address it was saved for, so the test cannot send it anywhere else.
 */
export class TestSystemAiSettingsCommand implements Command<Props, AiConnectionTestResult> {
  constructor(
    private readonly repository: SystemAiSettingsRepository,
    private readonly testConnection: TestAiConnection,
    private readonly audit: CreateAuditLogEntry,
  ) {}

  async execute(props: Props): Promise<AiConnectionTestResult> {
    const next = checkAiSettingsInput(props.input);
    const saved = await this.repository.find();
    const apiKey = aiKeyForRequest(next, saved);

    let result: AiConnectionTestResult;
    if (!apiKey && !AI_PROVIDER_PROFILES[next.provider].keyOptional) {
      result = { success: false, error: 'Type the API key: the saved one is only used with the same provider and address', errorCode: 'ai-key-required' };
    } else {
      result = await this.testConnection.execute({ provider: next.provider, baseUrl: next.address, model: next.model, apiKey });
    }

    await this.audit.execute({
      action: AuditAction.SYSTEM_AI_TEST_CONNECTION,
      entityType: 'system-ai-settings',
      entityId: 'system',
      userId: props.userId,
      workspaceId: null,
      metadata: {
        provider: next.provider,
        model: next.model,
        address: next.address,
        success: result.success,
        ...(result.success ? {} : { error: result.error, errorCode: result.errorCode }),
      },
      category: AuditCategory.SYSTEM,
      level: result.success ? AuditLevel.INFO : AuditLevel.WARNING,
      source: 'ui',
    });
    return result;
  }
}
