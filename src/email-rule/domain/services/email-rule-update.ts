import { EntityNotFoundError } from '../../../shared/domain/errors';
import { EmailRule } from '../entities/email-rule';
import { EmailRuleRepository } from '../repositories/email-rule.repository';
import { cleanConditionSets } from '../email-rule-conditions';
import { cleanActions } from '../email-rule-actions';
import { EmailRuleReferences } from '../repositories/email-rule-references';
import { ensureActionReferences, ensureSomeAction } from './email-rule-create';

interface UpdateEmailRuleProps {
  id: string;
  /** The workspace of the caller; an item of any other workspace is not found. */
  workspaceId: string;
  name?: string;
  isActive?: boolean;
  stopProcessing?: boolean;
  mailboxIds?: string[];
  /** Condition sets as sent; checked here. */
  conditions?: unknown;
  actions?: unknown;
}

export class UpdateEmailRule {
  constructor(
    private readonly repository: EmailRuleRepository,
    /** Checks the ids the actions point to; without it they are taken as sent. */
    private readonly references?: EmailRuleReferences,
  ) {}

  async execute(props: UpdateEmailRuleProps): Promise<EmailRule> {
    const rule = await this.repository.findById(props.id);
    if (!rule || rule.workspaceId !== props.workspaceId) throw new EntityNotFoundError('Email rule not found');

    if (props.name !== undefined) rule.name = props.name;
    if (props.isActive !== undefined) rule.isActive = props.isActive;
    if (props.stopProcessing !== undefined) rule.stopProcessing = props.stopProcessing;
    if (props.mailboxIds !== undefined) rule.mailboxIds = props.mailboxIds;
    if (props.conditions !== undefined) rule.conditions = cleanConditionSets(props.conditions);
    if (props.actions !== undefined) {
      const actions = cleanActions(props.actions);
      ensureSomeAction(actions);
      rule.actions = actions;
      await ensureActionReferences(this.references, rule.workspaceId, rule.actions);
    }

    await this.repository.update(rule);
    return rule;
  }
}
