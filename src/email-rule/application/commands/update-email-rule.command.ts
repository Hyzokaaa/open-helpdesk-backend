import { Command } from '../../../shared/domain/command';
import { UpdateEmailRule } from '../../domain/services/email-rule-update';

interface Props {
  id: string;
  workspaceId: string;
  name?: string;
  isActive?: boolean;
  stopProcessing?: boolean;
  mailboxIds?: string[];
  conditions?: unknown;
  actions?: unknown;
}

export class UpdateEmailRuleCommand implements Command<Props, void> {
  constructor(private readonly updateEmailRule: UpdateEmailRule) {}

  async execute(props: Props): Promise<void> {
    await this.updateEmailRule.execute(props);
  }
}
