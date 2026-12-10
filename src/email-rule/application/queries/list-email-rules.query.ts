import { Query } from '../../../shared/domain/query';
import { EmailRuleRepository } from '../../domain/repositories/email-rule.repository';
import { RuleConditionSet, RuleAction } from '../../domain/entities/email-rule';
import { actionPeople } from '../../domain/email-rule-actions';
import { DescribeWorkspacePeople } from '../../../workspace/domain/services/workspace-people-describe';
import { WorkspacePersonView } from '../../../workspace/domain/workspace-people';

interface Props {
  workspaceId: string;
}

export interface EmailRuleListItem {
  id: string;
  name: string;
  position: number;
  isActive: boolean;
  stopProcessing: boolean;
  mailboxIds: string[];
  conditions: RuleConditionSet[];
  actions: RuleAction[];
}

export interface EmailRuleList {
  rules: EmailRuleListItem[];
  /** The people the rules' actions point at, by id; who left the workspace is not here. */
  people: Record<string, WorkspacePersonView>;
}

export class ListEmailRulesQuery implements Query<Props, EmailRuleList> {
  constructor(
    private readonly repository: EmailRuleRepository,
    private readonly describePeople: DescribeWorkspacePeople,
  ) {}

  async execute(props: Props): Promise<EmailRuleList> {
    const found = await this.repository.findByWorkspaceId(props.workspaceId);
    const people = await this.describePeople.execute(props.workspaceId, found.flatMap((r) => actionPeople(r.actions)));
    const rules = found.map((r) => ({
      id: r.getId(),
      name: r.name,
      position: r.position,
      isActive: r.isActive,
      stopProcessing: r.stopProcessing,
      mailboxIds: r.mailboxIds,
      conditions: r.conditions,
      actions: r.actions,
    }));
    return { rules, people };
  }
}
