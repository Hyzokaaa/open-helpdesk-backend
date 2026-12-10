import { AiModelOption, AiModelSource, AiProviderAccess } from '../ai-config';
import { AiFailureKind, AiProviderError } from '../errors';

export type AiModelListResult =
  | { success: true; models: AiModelOption[] }
  | { success: false; error: string; errorCode: AiFailureKind | 'ai-key-required' };

/** More than anyone scrolls through; the field still takes any name typed. */
const MAX_MODELS = 500;

/**
 * Models that cannot write a reply: embeddings, speech, images, moderation. Some providers list
 * them next to the chat models, and they would only be noise when choosing one.
 */
const NOT_FOR_WRITING = /(embed|whisper|tts|dall-e|moderation|transcri|realtime|audio|image|rerank)/i;

/**
 * The models a provider offers for writing, to suggest them while the model is typed. A failure is
 * an answer, not an error: the field then works without suggestions.
 */
export class ListAiModels {
  constructor(private readonly source: AiModelSource) {}

  async execute(access: AiProviderAccess): Promise<AiModelListResult> {
    let models: AiModelOption[];
    try {
      models = await this.source.list(access);
    } catch (error) {
      if (error instanceof AiProviderError) return { success: false, error: error.message, errorCode: error.kind };
      return { success: false, error: error instanceof Error ? error.message : String(error), errorCode: 'provider-error' };
    }

    const seen = new Set<string>();
    const usable = models.filter((model) => {
      const id = model.id.trim();
      if (!id || seen.has(id) || NOT_FOR_WRITING.test(id)) return false;
      seen.add(id);
      return true;
    });
    usable.sort((a, b) => a.id.localeCompare(b.id));
    return { success: true, models: usable.slice(0, MAX_MODELS) };
  }
}
