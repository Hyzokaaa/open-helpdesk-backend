import { TicketPriority } from '../../../ticket/domain/enums/ticket-priority.enum';
import { EmailRuleRepository } from '../repositories/email-rule.repository';
import { EmailRule } from '../entities/email-rule';
import { EmailRuleActionType } from '../enums/email-rule-action-type.enum';
import { EmailRuleContext, conditionsMatch } from '../email-rule-conditions';
import { idList, parseNotifyTargets } from '../email-rule-actions';

export type { EmailRuleContext } from '../email-rule-conditions';

/** A rule that matched the email and did something to it. */
export interface AppliedEmailRule {
  id: string;
  name: string;
}

export interface EmailRuleResult {
  action: 'proceed' | 'reject';
  priority?: TicketPriority;
  category?: string;
  departmentId?: string;
  organizationId?: string;
  tagIds?: string[];
  assigneeId?: string;
  /** The workspace status, and the rule that set it (a discarded ticket gives it as the reason). */
  statusId?: string;
  statusRule?: AppliedEmailRule;
  /** When statusId is a resolved status: the ticket still counts in the reports. */
  statusCountsInMetrics?: boolean;
  /** When statusId is a resolved status: the team is told of the new ticket. */
  statusNotifiesTeam?: boolean;
  projectId?: string;
  /** Custom field id → the value as the rule has it (text); a later rule overwrites the same field. */
  customFields?: Record<string, string>;
  /** Followers to add; they add up across rules. */
  participantIds?: string[];
  /** Team members and departments to tell; they add up across rules. */
  notify?: { userIds: string[]; departmentIds: string[]; rules: AppliedEmailRule[] };
  /** The first rule that said no email goes out about this ticket. */
  doNotEmail?: AppliedEmailRule;
  /** The first rule that said the sender gets no emails at all (their contact is flagged). */
  doNotEmailSender?: AppliedEmailRule;
  /** Automatic messages to add to the new ticket, in the order the rules ran. */
  comments?: { text: string; rule: AppliedEmailRule }[];
  /** Every rule that matched, in the order they ran. */
  appliedRules: AppliedEmailRule[];
  /** The rule that rejected the email. */
  rejectedBy?: AppliedEmailRule;
}

/**
 * Runs the workspace's rules on an email, top to bottom like steps: every rule that matches
 * applies its actions, a later one overwrites what an earlier one set, tags add up, a reject
 * ends it on the spot, and a matching rule with "Stop here" ends it after its own actions.
 */
export class EvaluateEmailRules {
  constructor(private readonly repository: EmailRuleRepository) {}

  async execute(context: EmailRuleContext, workspaceId: string, mailboxId: string): Promise<EmailRuleResult> {
    const rules = await this.repository.findByWorkspaceId(workspaceId);
    const applicable = rules
      .filter((r) => r.isActive)
      .filter((r) => r.mailboxIds.length === 0 || r.mailboxIds.includes(mailboxId))
      .sort((a, b) => a.position - b.position);

    const result: EmailRuleResult = { action: 'proceed', appliedRules: [] };
    for (const rule of applicable) {
      if (!conditionsMatch(rule.conditions, context)) continue;
      const applied = { id: rule.getId(), name: rule.name };
      result.appliedRules.push(applied);
      if (this.apply(rule, result)) {
        result.rejectedBy = applied;
        return result;
      }
      if (rule.stopProcessing) break;
    }
    return result;
  }

  /** Applies a rule's actions; true when it rejects the email. */
  private apply(rule: EmailRule, result: EmailRuleResult): boolean {
    const applied: AppliedEmailRule = { id: rule.getId(), name: rule.name };
    for (const action of rule.actions) {
      switch (action.type) {
        case EmailRuleActionType.REJECT:
          result.action = 'reject';
          return true;
        case EmailRuleActionType.SET_DEPARTMENT:
          result.departmentId = action.value;
          break;
        case EmailRuleActionType.SET_PRIORITY:
          result.priority = action.value as TicketPriority;
          break;
        case EmailRuleActionType.SET_CATEGORY:
          result.category = action.value;
          break;
        case EmailRuleActionType.ADD_TAGS: {
          const tags = (action.value ?? '').split(',').map((t) => t.trim()).filter(Boolean);
          result.tagIds = [...new Set([...(result.tagIds ?? []), ...tags])];
          break;
        }
        case EmailRuleActionType.ASSIGN_TO:
          result.assigneeId = action.value;
          break;
        case EmailRuleActionType.SET_ORGANIZATION:
          result.organizationId = action.value;
          break;
        case EmailRuleActionType.SET_STATUS:
          result.statusId = action.value;
          result.statusCountsInMetrics = action.countInMetrics === true;
          result.statusNotifiesTeam = action.notifyTeam === true;
          result.statusRule = applied;
          break;
        case EmailRuleActionType.SET_PROJECT:
          result.projectId = action.value;
          break;
        case EmailRuleActionType.SET_CUSTOM_FIELD:
          if (action.fieldId) result.customFields = { ...(result.customFields ?? {}), [action.fieldId]: action.value ?? '' };
          break;
        case EmailRuleActionType.ADD_PARTICIPANTS:
          result.participantIds = [...new Set([...(result.participantIds ?? []), ...idList(action.value)])];
          break;
        case EmailRuleActionType.NOTIFY: {
          const targets = parseNotifyTargets(action.value);
          const notify = result.notify ?? { userIds: [], departmentIds: [], rules: [] };
          result.notify = {
            userIds: [...new Set([...notify.userIds, ...targets.userIds])],
            departmentIds: [...new Set([...notify.departmentIds, ...targets.departmentIds])],
            rules: notify.rules.some((r) => r.id === applied.id) ? notify.rules : [...notify.rules, applied],
          };
          break;
        }
        case EmailRuleActionType.DO_NOT_EMAIL:
          // Either way this ticket gets no emails; "sender" also flags the contact
          result.doNotEmail ??= applied;
          if (action.value === 'sender') result.doNotEmailSender ??= applied;
          break;
        case EmailRuleActionType.ADD_COMMENT:
          if (action.value) (result.comments ??= []).push({ text: action.value, rule: applied });
          break;
      }
    }
    return false;
  }
}
