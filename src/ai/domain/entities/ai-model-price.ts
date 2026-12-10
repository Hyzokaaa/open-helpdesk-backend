import { Id } from '../../../shared/domain/id';
import { AiProvider } from '../enums/ai-provider.enum';

interface Props {
  id: string;
  provider: AiProvider;
  model: string;
  input: number;
  output: number;
  cacheRead: number | null;
  cacheWrite: number | null;
}

/**
 * The price an administrator set for one model, in USD per million tokens. It wins over the published
 * list: negotiated rates, a proxy, or a model on the installation's own server (which may cost zero).
 */
export class AiModelPrice {
  readonly id: Id;
  provider: AiProvider;
  model: string;
  input: number;
  output: number;
  cacheRead: number | null;
  cacheWrite: number | null;

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.provider = props.provider;
    this.model = props.model;
    this.input = props.input;
    this.output = props.output;
    this.cacheRead = props.cacheRead;
    this.cacheWrite = props.cacheWrite;
  }

  getId(): string {
    return this.id.get();
  }
}
