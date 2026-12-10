import { Id } from '../../../shared/domain/id';
import { AiProvider } from '../enums/ai-provider.enum';

interface Props {
  id: string;
  provider: AiProvider;
  baseUrl: string | null;
  model: string;
  apiKey: string | null;
  apiKeyUnreadable?: boolean;
}

/** The installation's AI provider, set in Administration. */
export class SystemAiSettings {
  readonly id: Id;
  provider: AiProvider;
  /** Only kept for providers whose address can be changed (a local or other compatible server). */
  baseUrl: string | null;
  model: string;
  apiKey: string | null;
  /** The saved key can no longer be read (the encryption key changed): it has to be entered again. */
  apiKeyUnreadable: boolean;

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.provider = props.provider;
    this.baseUrl = props.baseUrl;
    this.model = props.model;
    this.apiKey = props.apiKey;
    this.apiKeyUnreadable = props.apiKeyUnreadable ?? false;
  }

  getId(): string {
    return this.id.get();
  }
}
