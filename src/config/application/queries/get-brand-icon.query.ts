import { Query } from '../../../shared/domain/query';
import { FindBrandIcon } from '../../domain/services/brand-icon-find';

interface Props {
  host: string | null;
}

export class GetBrandIconQuery implements Query<Props, string | null> {
  constructor(private readonly findBrandIcon: FindBrandIcon) {}

  async execute(props: Props): Promise<string | null> {
    return this.findBrandIcon.execute(props.host);
  }
}
