import { Id } from '../../../shared/domain/id';
import { EmailRuleActionType } from '../enums/email-rule-action-type.enum';
import { RuleConditionSet } from '../email-rule-conditions';

export type { RuleCondition, RuleConditionLine, RuleConditionSet } from '../email-rule-conditions';

export interface RuleAction {
  type: EmailRuleActionType;
  value?: string;
  /** The custom field a set-custom-field action fills. */
  fieldId?: string;
}

interface Props {
  id: string;
  workspaceId: string;
  name: string;
  position: number;
  isActive: boolean;
  /** When this rule matches, the rules below it are not looked at. */
  stopProcessing: boolean;
  mailboxIds: string[];
  conditions: RuleConditionSet[];
  actions: RuleAction[];
}

export class EmailRule {
  readonly id: Id;
  workspaceId: string;
  name: string;
  position: number;
  isActive: boolean;
  stopProcessing: boolean;
  mailboxIds: string[];
  /** Any of these sets must match (an empty list matches every email). */
  conditions: RuleConditionSet[];
  actions: RuleAction[];

  constructor(props: Props) {
    this.id = new Id(props.id);
    this.workspaceId = props.workspaceId;
    this.name = props.name;
    this.position = props.position;
    this.isActive = props.isActive;
    this.stopProcessing = props.stopProcessing;
    this.mailboxIds = props.mailboxIds;
    this.conditions = props.conditions;
    this.actions = props.actions;
  }

  getId(): string {
    return this.id.get();
  }
}
