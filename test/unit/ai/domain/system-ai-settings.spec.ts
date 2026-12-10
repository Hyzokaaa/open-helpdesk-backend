import { SaveSystemAiSettings } from '../../../../src/ai/domain/services/system-ai-settings-save';
import { ResolveAiConfig } from '../../../../src/ai/domain/services/ai-config-resolve';
import { TestAiConnection } from '../../../../src/ai/domain/services/ai-connection-test';
import { TestSystemAiSettingsCommand } from '../../../../src/ai/application/commands/test-system-ai-settings.command';
import { SaveSystemAiSettingsCommand } from '../../../../src/ai/application/commands/save-system-ai-settings.command';
import { GetSystemAiSettingsQuery } from '../../../../src/ai/application/queries/get-system-ai-settings.query';
import { AiClientFactory, AiProviderConfig } from '../../../../src/ai/domain/ai-config';
import { AIService } from '../../../../src/ai/domain/ai.service';
import { AiProviderError } from '../../../../src/ai/domain/errors';
import { SystemAiSettings } from '../../../../src/ai/domain/entities/system-ai-settings';
import { AiProvider } from '../../../../src/ai/domain/enums/ai-provider.enum';
import { CreateAuditLogEntry } from '../../../../src/audit-log/domain/services/audit-log-create';
import { AuditAction } from '../../../../src/audit-log/domain/enums/audit-action.enum';
import { DomainValidationError } from '../../../../src/shared/domain/errors';
import { KEEP_STORED_PASSWORD } from '../../../../src/shared/domain/stored-password';
import { MockSystemAiSettingsRepository } from '../../../mocks/mock-system-ai-settings.repository';
import { MockAuditLogRepository } from '../../../mocks/mock-audit-log.repository';
import { FakeIdGenerator } from '../../../mocks/fake-id-generator';

class RecordingFactory implements AiClientFactory {
  configs: AiProviderConfig[] = [];
  failWith: AiProviderError | null = null;

  create(config: AiProviderConfig): AIService {
    this.configs.push(config);
    return {
      complete: async () => {
        if (this.failWith) throw this.failWith;
        return { content: 'OK', provider: config.provider, model: config.model };
      },
    };
  }
}

function saved(props: Partial<ConstructorParameters<typeof SystemAiSettings>[0]> = {}) {
  return new SystemAiSettings({ id: 's1', provider: AiProvider.ANTHROPIC, baseUrl: null, model: 'claude-haiku-5-5', apiKey: 'sk-saved', ...props });
}

describe('SaveSystemAiSettings', () => {
  let repository: MockSystemAiSettingsRepository;
  let save: SaveSystemAiSettings;

  beforeEach(() => {
    repository = new MockSystemAiSettingsRepository();
    save = new SaveSystemAiSettings(new FakeIdGenerator(), repository);
  });

  it('saves a provider with its key and reports what changed, never the key', async () => {
    const { changes } = await save.execute({ provider: 'anthropic', model: ' claude-haiku-5-5 ', apiKey: 'sk-new' });

    expect(repository.settings).toMatchObject({ provider: AiProvider.ANTHROPIC, model: 'claude-haiku-5-5', apiKey: 'sk-new', baseUrl: null });
    expect(changes).toEqual({ keyChanged: true, provider: { from: null, to: 'anthropic' }, model: { from: null, to: 'claude-haiku-5-5' } });
    expect(JSON.stringify(changes)).not.toContain('sk-new');
  });

  it('keeps the saved key when only the model changes', async () => {
    repository.settings = saved();
    await save.execute({ provider: 'anthropic', model: 'claude-sonnet-5-5', apiKey: KEEP_STORED_PASSWORD });
    expect(repository.settings).toMatchObject({ model: 'claude-sonnet-5-5', apiKey: 'sk-saved' });
  });

  it('refuses to carry the saved key to another provider', async () => {
    repository.settings = saved();
    await expect(save.execute({ provider: 'openai', model: 'gpt-5-mini' })).rejects.toMatchObject({ code: 'ai-key-required' });
  });

  it('never carries the saved key to another address of the same provider', async () => {
    repository.settings = saved({ provider: AiProvider.OPENAI_COMPATIBLE, baseUrl: 'https://llm.example.com/v1', apiKey: 'sk-saved' });
    await save.execute({ provider: 'openai-compatible', baseUrl: 'https://attacker.example.net/v1', model: 'm' });
    expect(repository.settings).toMatchObject({ baseUrl: 'https://attacker.example.net/v1', apiKey: null });
  });

  it('drops the saved key when switching to a provider that needs none', async () => {
    repository.settings = saved();
    await save.execute({ provider: 'ollama', model: 'llama3.2' });
    expect(repository.settings).toMatchObject({ provider: AiProvider.OLLAMA, apiKey: null, baseUrl: null });
  });

  it('ignores a typed address for providers whose address is fixed', async () => {
    await save.execute({ provider: 'groq', baseUrl: 'https://elsewhere.example.com', model: 'm', apiKey: 'k' });
    expect(repository.settings?.baseUrl).toBeNull();
  });

  it('needs an address for another compatible server, and a valid one', async () => {
    await expect(save.execute({ provider: 'openai-compatible', model: 'm' })).rejects.toMatchObject({ code: 'ai-base-url-required' });
    await expect(save.execute({ provider: 'openai-compatible', baseUrl: 'ftp://x', model: 'm' })).rejects.toMatchObject({ code: 'ai-base-url-invalid' });
  });

  it('rejects an unknown provider, a missing model and a missing key', async () => {
    await expect(save.execute({ provider: 'skynet', model: 'm', apiKey: 'k' })).rejects.toBeInstanceOf(DomainValidationError);
    await expect(save.execute({ provider: 'anthropic', model: '  ', apiKey: 'k' })).rejects.toMatchObject({ code: 'ai-model-required' });
    await expect(save.execute({ provider: 'anthropic', model: 'm' })).rejects.toMatchObject({ code: 'ai-key-required' });
  });

  it('keeps an unreadable key as it is until a new one is typed', async () => {
    repository.settings = saved({ apiKey: null, apiKeyUnreadable: true });
    await save.execute({ provider: 'anthropic', model: 'claude-haiku-5-5' });
    expect(repository.settings).toMatchObject({ apiKey: null, apiKeyUnreadable: true });
    await save.execute({ provider: 'anthropic', model: 'claude-haiku-5-5', apiKey: 'sk-fresh' });
    expect(repository.settings).toMatchObject({ apiKey: 'sk-fresh', apiKeyUnreadable: false });
  });
});

describe('ResolveAiConfig', () => {
  it('gives nothing without settings, with an unreadable key or without a needed key', async () => {
    const repository = new MockSystemAiSettingsRepository();
    const resolve = new ResolveAiConfig(repository);
    expect(await resolve.resolve({})).toBeNull();
    repository.settings = saved({ apiKey: null, apiKeyUnreadable: true });
    expect(await resolve.resolve({})).toBeNull();
    repository.settings = saved({ apiKey: null });
    expect(await resolve.resolve({})).toBeNull();
  });

  it('resolves the address of each provider', async () => {
    const repository = new MockSystemAiSettingsRepository();
    const resolve = new ResolveAiConfig(repository);
    repository.settings = saved();
    expect(await resolve.resolve({})).toEqual({ provider: AiProvider.ANTHROPIC, baseUrl: null, model: 'claude-haiku-5-5', apiKey: 'sk-saved' });
    repository.settings = saved({ provider: AiProvider.GEMINI, model: 'gemini-flash' });
    expect((await resolve.resolve({}))?.baseUrl).toBe('https://generativelanguage.googleapis.com/v1beta/openai');
    repository.settings = saved({ provider: AiProvider.OLLAMA, model: 'llama3.2', apiKey: null });
    expect(await resolve.resolve({})).toMatchObject({ baseUrl: 'http://localhost:11434/v1', apiKey: null });
  });
});

describe('TestSystemAiSettingsCommand', () => {
  let repository: MockSystemAiSettingsRepository;
  let factory: RecordingFactory;
  let audit: MockAuditLogRepository;
  let command: TestSystemAiSettingsCommand;

  beforeEach(() => {
    repository = new MockSystemAiSettingsRepository();
    factory = new RecordingFactory();
    audit = new MockAuditLogRepository();
    command = new TestSystemAiSettingsCommand(repository, new TestAiConnection(factory), new CreateAuditLogEntry(new FakeIdGenerator(), audit));
  });

  it('tests with the saved key for the same provider and address, and audits without the key', async () => {
    repository.settings = saved();
    const result = await command.execute({ input: { provider: 'anthropic', model: 'claude-haiku-5-5', apiKey: KEEP_STORED_PASSWORD }, userId: 'u1' });

    expect(result).toEqual({ success: true, model: 'claude-haiku-5-5' });
    expect(factory.configs[0].apiKey).toBe('sk-saved');
    expect(audit.entries[0].action).toBe(AuditAction.SYSTEM_AI_TEST_CONNECTION);
    expect(JSON.stringify(audit.entries[0].metadata)).not.toContain('sk-saved');
  });

  it('never sends the saved key to a typed address', async () => {
    repository.settings = saved({ provider: AiProvider.OPENAI_COMPATIBLE, baseUrl: 'https://llm.example.com/v1' });
    await command.execute({ input: { provider: 'openai-compatible', baseUrl: 'https://attacker.example.net/v1', model: 'm' }, userId: 'u1' });
    expect(factory.configs[0]).toMatchObject({ baseUrl: 'https://attacker.example.net/v1', apiKey: null });
  });

  it('asks for the key when another provider that needs one is tested', async () => {
    repository.settings = saved();
    const result = await command.execute({ input: { provider: 'openai', model: 'gpt-5-mini' }, userId: 'u1' });
    expect(result).toMatchObject({ success: false, errorCode: 'ai-key-required' });
    expect(factory.configs).toHaveLength(0);
  });

  it('reports the provider failure with its kind', async () => {
    factory.failWith = new AiProviderError('Anthropic error (401): invalid x-api-key', 'invalid-key', 401);
    const result = await command.execute({ input: { provider: 'anthropic', model: 'claude-haiku-5-5', apiKey: 'sk-wrong' }, userId: 'u1' });
    expect(result).toEqual({ success: false, error: 'Anthropic error (401): invalid x-api-key', errorCode: 'invalid-key' });
  });
});

describe('SaveSystemAiSettingsCommand and GetSystemAiSettingsQuery', () => {
  it('audits the change and never returns the key', async () => {
    const repository = new MockSystemAiSettingsRepository();
    const audit = new MockAuditLogRepository();
    const ids = new FakeIdGenerator();
    await new SaveSystemAiSettingsCommand(new SaveSystemAiSettings(ids, repository), new CreateAuditLogEntry(ids, audit))
      .execute({ input: { provider: 'anthropic', model: 'claude-haiku-5-5', apiKey: 'sk-secret' }, userId: 'u1' });

    expect(audit.entries[0].action).toBe(AuditAction.SYSTEM_AI_SETTINGS_CONFIGURED);
    expect(JSON.stringify(audit.entries[0].metadata)).not.toContain('sk-secret');
    const view = await new GetSystemAiSettingsQuery(repository).execute();
    expect(view.settings).toEqual({ provider: 'anthropic', baseUrl: null, model: 'claude-haiku-5-5', hasKey: true, keyUnreadable: false });
    expect(JSON.stringify(view)).not.toContain('sk-secret');
    expect(view.providers.map((p) => p.id)).toContain('openai-compatible');
  });
});
