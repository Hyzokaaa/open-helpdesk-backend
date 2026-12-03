import { Query } from '../../../shared/domain/query';
import { ResolveMatrixHomeserver, ResolvedMatrixHomeserver } from '../../domain/services/matrix-homeserver-resolve';

interface Props {
  userId: string;
}

/** The homeserver a bot's Matrix ID leads to, for the form to fill in its address. */
export class ResolveMatrixHomeserverQuery implements Query<Props, ResolvedMatrixHomeserver> {
  constructor(private readonly resolve: ResolveMatrixHomeserver) {}

  async execute(props: Props): Promise<ResolvedMatrixHomeserver> {
    return this.resolve.execute(props.userId);
  }
}
