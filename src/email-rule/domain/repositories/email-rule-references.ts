import { RuleAction } from '../entities/email-rule';

/**
 * Checks that what a rule's actions point to (a status, a member, a field…) belongs to the rule's
 * workspace and can be used: a rule never reaches into another workspace, and a typo'd or deleted
 * id is refused when the rule is saved instead of failing silently on every email.
 */
export interface EmailRuleReferences {
  /** One line per action that points to something it cannot use; empty when all is well. */
  problems(workspaceId: string, actions: RuleAction[]): Promise<string[]>;
}
