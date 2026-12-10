import { ListAiModels } from '../../../../src/ai/domain/services/ai-models-list';
import { ListSystemAiModelsQuery } from '../../../../src/ai/application/queries/list-system-ai-models.query';
import { AiModelOption, AiModelSource, AiProviderAccess } from '../../../../src/ai/domain/ai-config';
import { AiProviderError } from '../../../../src/ai/domain/errors';
import { SystemAiSettings } from '../../../../src/ai/domain/entities/system-ai-settings';
import { AiProvider } from '../../../../src/ai/domain/enums/ai-provider.enum';
import { MockSystemAiSettingsRepository } from '../../../mocks/mock-system-ai-settings.repository';

class RecordingSource implements AiModelSource {
  calls: AiProviderAccess[] = [];
  models: AiModelOption[] = [];
  failWith: Error | null = null;

  async list(access: AiProviderAccess): Promise<AiModelOption[]> {
    this.calls.push(access);
    if (this.failWith) throw this.failWith;
    return this.models;
  }
}

describe('ListAiModels', () => {
  it('keeps the models that write, once each and in order', async () => {
    const source = new RecordingSource();
    source.models = [
      { id: 'gpt-5-mini', name: null },
      { id: 'text-embedding-3-large', name: null },
      { id: 'whisper-1', name: null },
      { id: 'gpt-4o-mini-tts', name: null },
      { id: 'dall-e-3', name: null },
      { id: 'gpt-5', name: null },
      { id: 'gpt-5', name: null },
      { id: ' ', name: null },
    ];

    const result = await new ListAiModels(source).execute({ provider: AiProvider.OPENAI, baseUrl: 'https://api.openai.com/v1', apiKey: 'k' });

    expect(result).toEqual({ success: true, models: [{ id: 'gpt-5', name: null }, { id: 'gpt-5-mini', name: null }] });
  });

  it('answers a provider failure with its kind instead of throwing', async () => {
    const source = new RecordingSource();
    source.failWith = new AiProviderError('Anthropic error (401): invalid x-api-key', 'invalid-key', 401);

    const result = await new ListAiModels(source).execute({ provider: AiProvider.ANTHROPIC, baseUrl: null, apiKey: 'bad' });

    expect(result).toEqual({ success: false, error: 'Anthropic error (401): invalid x-api-key', errorCode: 'invalid-key' });
  });
});

describe('ListSystemAiModelsQuery', () => {
  let repository: MockSystemAiSettingsRepository;
  let source: RecordingSource;
  let query: ListSystemAiModelsQuery;

  beforeEach(async () => {
    repository = new MockSystemAiSettingsRepository();
    await repository.save(new SystemAiSettings({ id: 's1', provider: AiProvider.OPENAI_COMPATIBLE, baseUrl: 'https://llm.example.com/v1', model: 'm', apiKey: 'sk-saved' }));
    source = new RecordingSource();
    query = new ListSystemAiModelsQuery(repository, new ListAiModels(source));
  });

  it('uses the saved key for the provider and address it was saved for', async () => {
    await query.execute({ input: { provider: 'openai-compatible', baseUrl: 'https://LLM.example.com/v1/', apiKey: '__keep__' } });

    expect(source.calls).toEqual([{ provider: AiProvider.OPENAI_COMPATIBLE, baseUrl: 'https://LLM.example.com/v1', apiKey: 'sk-saved' }]);
  });

  it('never sends the saved key to another address', async () => {
    await query.execute({ input: { provider: 'openai-compatible', baseUrl: 'https://elsewhere.example.com/v1' } });

    expect(source.calls[0].apiKey).toBeNull();
  });

  it('asks for the key when the provider needs one and none can be used', async () => {
    const result = await query.execute({ input: { provider: 'anthropic' } });

    expect(result).toEqual({ success: false, error: 'Type the API key to see the models', errorCode: 'ai-key-required' });
    expect(source.calls).toEqual([]);
  });

  it('uses the key typed', async () => {
    await query.execute({ input: { provider: 'anthropic', apiKey: ' sk-typed ' } });

    expect(source.calls).toEqual([{ provider: AiProvider.ANTHROPIC, baseUrl: null, apiKey: 'sk-typed' }]);
  });
});
