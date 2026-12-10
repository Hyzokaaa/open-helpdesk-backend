import { Command } from '../../../shared/domain/command';
import { ResetTableLayout } from '../../domain/services/table-layout-reset';

export class ResetTableLayoutCommand implements Command<{ userId: string; tableKey: string }, void> {
  constructor(private readonly resetLayout: ResetTableLayout) {}

  execute(props: { userId: string; tableKey: string }): Promise<void> {
    return this.resetLayout.execute(props);
  }
}
