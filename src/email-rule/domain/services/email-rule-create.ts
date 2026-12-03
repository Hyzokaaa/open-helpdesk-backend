import { IdGenerator } from '../../../shared/domain/id-generator';
import { EmailRule } from '../entities/email-rule';
import { EmailRuleRepository } from '../repositories/email-rule.repository';
import { cleanConditionSets } from '../email-rule-conditions';
import { cleanActions } from '../email-rule-actions';
import { EmailRuleReferences } from '../repositories/email-rule-references';
import { DomainValidationError } from '../../../shared/domain/errors';
import { RuleAction } from '../entities/email-rule';

/** Refuses actions that point to something outside the workspace or unusable, saying what. */
export async function ensureActionReferences(references: EmailRuleReferences | undefined, workspaceId: string, actions: RuleAction[]): Promise<void> {
  if (!references) return;
  const problems = await references.problems(workspaceId, actions);
  if (problems.length > 0) throw new DomainValidationError(problems.join('; '));
}

/** A rule without actions would match emails and do nothing, which looks like a rule that works. */
export function ensureSomeAction(actions: RuleAction[]): void {
  if (actions.length === 0) throw new DomainValidationError('Add at least one action');
}


interface CreateEmailRuleProps {
  workspaceId: string;
  name: string;
  mailboxIds: string[];
  /** Condition sets as sent; checked here. */
  conditions: unknown;
  actions: unknown;
  stopProcessing?: boolean;
}

export class CreateEmailRule {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly repository: EmailRuleRepository,
    /** Checks the ids the actions point to; without it they are taken as sent. */
    private readonly references?: EmailRuleReferences,
  ) {}

  async execute(props: CreateEmailRuleProps): Promise<EmailRule> {
    const conditions = cleanConditionSets(props.conditions);
    const actions = cleanActions(props.actions);
    ensureSomeAction(actions);
    await ensureActionReferences(this.references, props.workspaceId, actions);
    const existing = await this.repository.findByWorkspaceId(props.workspaceId);
    const maxPosition = existing.reduce((max, r) => Math.max(max, r.position), -1);

    const rule = new EmailRule({
      id: this.idGenerator.create(),
      workspaceId: props.workspaceId,
      name: props.name,
      position: maxPosition + 1,
      isActive: true,
      // A new rule lets the ones below it run too, unless asked otherwise
      stopProcessing: props.stopProcessing ?? false,
      mailboxIds: props.mailboxIds,
      conditions,
      actions,
    });

    await this.repository.create(rule);
    return rule;
  }
}
