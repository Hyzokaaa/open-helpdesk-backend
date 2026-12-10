import { OpenAICompatibleAIService, listCompatibleModels } from '../../../../src/ai/infrastructure/openai-compatible-ai.service';
import { AiHttpGet, AiHttpPost } from '../../../../src/ai/infrastructure/ai-http';
import { AiProvider } from '../../../../src/ai/domain/enums/ai-provider.enum';
import { AiProviderError } from '../../../../src/ai/domain/errors';
import { PrivateNetworkUrlError } from '../../../../src/shared/infrastructure/private-network';

function recorder(status: number, body: unknown) {
  const calls: { url: string; headers: Record<string, string>; body: Record<string, unknown> }[] = [];
  const post: AiHttpPost = async (url, headers, raw) => {
    calls.push({ url, headers, body: JSON.parse(raw) });
    return { status, body: typeof body === 'string' ? body : JSON.stringify(body) };
  };
  return { calls, post };
}

const ok = { model: 'gpt-5-mini', choices: [{ message: { content: 'Hola' } }], usage: { prompt_tokens: 3, completion_tokens: 1, total_tokens: 4 } };

describe('OpenAICompatibleAIService', () => {
  it('sends no temperature and the limit name OpenAI expects', async () => {
    const { calls, post } = recorder(200, ok);
    const service = new OpenAICompatibleAIService({ provider: AiProvider.OPENAI, baseUrl: 'https://api.openai.com/v1', model: 'gpt-5-mini', apiKey: 'k' }, post);

    const result = await service.complete({ messages: [{ role: 'user', content: 'Hello' }], maxTokens: 50 });

    expect(calls[0].url).toBe('https://api.openai.com/v1/chat/completions');
    expect(calls[0].headers.Authorization).toBe('Bearer k');
    expect(calls[0].body).toEqual({ model: 'gpt-5-mini', messages: [{ role: 'user', content: 'Hello' }], max_completion_tokens: 50 });
    expect(result).toEqual({ content: 'Hola', provider: AiProvider.OPENAI, model: 'gpt-5-mini', usage: { inputTokens: 3, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0, reportedCostUsd: null } });
  });

  it('uses max_tokens and no Authorization header for a local server without key', async () => {
    const { calls, post } = recorder(200, ok);
    await new OpenAICompatibleAIService({ provider: AiProvider.OLLAMA, baseUrl: 'http://localhost:11434/v1', model: 'llama3.2', apiKey: null }, post)
      .complete({ messages: [{ role: 'user', content: 'Hi' }], maxTokens: 10 });

    expect(calls[0].body).toMatchObject({ max_tokens: 10 });
    expect(calls[0].body).not.toHaveProperty('max_completion_tokens');
    expect(calls[0].headers).not.toHaveProperty('Authorization');
  });

  it.each([
    [401, { error: { message: 'Invalid API key' } }, 'invalid-key'],
    [404, { error: { message: 'The model does not exist' } }, 'model-not-found'],
    [429, { error: { message: 'You exceeded your current quota' } }, 'quota'],
    [429, { error: { message: 'Rate limit reached' } }, 'rate-limited'],
    [500, 'upstream exploded', 'provider-error'],
  ])('turns a %s into a failure of kind %s', async (status, body, kind) => {
    const { post } = recorder(status, body);
    const service = new OpenAICompatibleAIService({ provider: AiProvider.GROQ, baseUrl: 'https://api.groq.com/openai/v1', model: 'm', apiKey: 'k' }, post);
    await expect(service.complete({ messages: [] })).rejects.toMatchObject({ kind, status });
  });

  it('tells an unreachable server from one on a forbidden private address', async () => {
    const config = { provider: AiProvider.OPENAI_COMPATIBLE, baseUrl: 'http://10.0.0.5/v1', model: 'm', apiKey: null };
    await expect(new OpenAICompatibleAIService(config, async () => { throw new PrivateNetworkUrlError(); }).complete({ messages: [] }))
      .rejects.toMatchObject({ kind: 'private-network' });
    await expect(new OpenAICompatibleAIService(config, async () => { throw new Error('ECONNREFUSED'); }).complete({ messages: [] }))
      .rejects.toBeInstanceOf(AiProviderError);
  });
});

describe('listCompatibleModels', () => {
  function getter(status: number, body: unknown) {
    const calls: { url: string; headers: Record<string, string> }[] = [];
    const get: AiHttpGet = async (url, headers) => {
      calls.push({ url, headers });
      return { status, body: typeof body === 'string' ? body : JSON.stringify(body) };
    };
    return { calls, get };
  }

  it('reads the /models list, with the names given and without Gemini\'s prefix', async () => {
    const { calls, get } = getter(200, { data: [{ id: 'models/gemini-2.5-flash' }, { id: 'openai/gpt-5', name: 'OpenAI: GPT-5' }, { nope: 1 }] });

    const models = await listCompatibleModels({ provider: AiProvider.GEMINI, baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', apiKey: 'k' }, get);

    expect(calls[0].url).toBe('https://generativelanguage.googleapis.com/v1beta/openai/models');
    expect(calls[0].headers.Authorization).toBe('Bearer k');
    expect(models).toEqual([{ id: 'gemini-2.5-flash', name: null }, { id: 'openai/gpt-5', name: 'OpenAI: GPT-5' }]);
  });

  it('sends no key when there is none, and maps a refusal to its kind', async () => {
    const { calls, get } = getter(401, { error: { message: 'Incorrect API key' } });

    await expect(listCompatibleModels({ provider: AiProvider.OLLAMA, baseUrl: 'http://localhost:11434/v1', apiKey: null }, get))
      .rejects.toMatchObject({ kind: 'invalid-key' });
    expect(calls[0].headers.Authorization).toBeUndefined();
  });

  it('refuses a private address as such', async () => {
    const get: AiHttpGet = async () => { throw new PrivateNetworkUrlError(); };

    await expect(listCompatibleModels({ provider: AiProvider.OPENAI_COMPATIBLE, baseUrl: 'http://10.0.0.5/v1', apiKey: null }, get))
      .rejects.toMatchObject({ kind: 'private-network' });
  });
});
