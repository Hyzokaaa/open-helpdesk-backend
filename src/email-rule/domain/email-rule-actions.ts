import { DomainValidationError } from '../../shared/domain/errors';
import { EmailRuleActionType } from './enums/email-rule-action-type.enum';
import { RuleAction } from './entities/email-rule';

export const MAX_ACTIONS = 20;
const TYPES = Object.values(EmailRuleActionType) as string[];

/** Actions that carry no value: they only say something happens. */
const WITHOUT_VALUE = new Set<string>([EmailRuleActionType.REJECT]);

/** How far a do-not-email action reaches. */
export type DoNotEmailScope = 'ticket' | 'sender';
export const DO_NOT_EMAIL_SCOPES: DoNotEmailScope[] = ['ticket', 'sender'];

/** The targets of a notify action: team members and departments. */
export interface NotifyTargets {
  userIds: string[];
  departmentIds: string[];
}

/** "user:<id>,department:<id>" read back; unknown prefixes are left out. */
export function parseNotifyTargets(value: string | undefined): NotifyTargets {
  const targets: NotifyTargets = { userIds: [], departmentIds: [] };
  for (const item of (value ?? '').split(',').map((v) => v.trim()).filter(Boolean)) {
    const [kind, id] = [item.slice(0, item.indexOf(':')), item.slice(item.indexOf(':') + 1)];
    if (!id) continue;
    if (kind === 'user' && !targets.userIds.includes(id)) targets.userIds.push(id);
    if (kind === 'department' && !targets.departmentIds.includes(id)) targets.departmentIds.push(id);
  }
  return targets;
}

/** The people the actions point at: the assignee, the followers and those told. */
export function actionPeople(actions: RuleAction[]): string[] {
  return actions.flatMap((a) => {
    if (a.type === EmailRuleActionType.ASSIGN_TO) return a.value ? [a.value] : [];
    if (a.type === EmailRuleActionType.ADD_PARTICIPANTS) return idList(a.value);
    if (a.type === EmailRuleActionType.NOTIFY) return parseNotifyTargets(a.value).userIds;
    return [];
  });
}

/** A comma list of ids, trimmed and without repeats. */
export function idList(value: string | undefined): string[] {
  return [...new Set((value ?? '').split(',').map((v) => v.trim()).filter(Boolean))];
}

/** The longest text an "add comment" action may carry. */
export const MAX_COMMENT_TEXT = 5000;

/** The actions as sent, checked: known types, a value where the type needs one, within the limit. */
export function cleanActions(raw: unknown): RuleAction[] {
  if (!Array.isArray(raw)) throw new DomainValidationError('Actions must be a list');
  if (raw.length > MAX_ACTIONS) throw new DomainValidationError(`A rule can have at most ${MAX_ACTIONS} actions`);
  return raw.map((item) => {
    const { type, value } = (item ?? {}) as { type?: unknown; value?: unknown };
    if (typeof type !== 'string' || !TYPES.includes(type)) throw new DomainValidationError('Unknown action');
    if (WITHOUT_VALUE.has(type)) return { type: type as EmailRuleActionType };
    if (value !== undefined && typeof value !== 'string') throw new DomainValidationError('Action values must be text');
    const action: RuleAction = { type: type as EmailRuleActionType, value: (value ?? '').trim() };
    if (type === EmailRuleActionType.DO_NOT_EMAIL) {
      // Without a scope it is the narrow one: only the ticket the email opens
      if (!action.value) action.value = 'ticket';
      if (!DO_NOT_EMAIL_SCOPES.includes(action.value as DoNotEmailScope)) throw new DomainValidationError('Do not email reaches "ticket" or "sender"');
    }
    if (type === EmailRuleActionType.SET_CUSTOM_FIELD) {
      const { fieldId } = item as { fieldId?: unknown };
      if (typeof fieldId !== 'string' || !fieldId.trim()) throw new DomainValidationError('A custom field action needs its field');
      action.fieldId = fieldId.trim();
    }
    if (type === EmailRuleActionType.SET_STATUS && (item as { countInMetrics?: unknown }).countInMetrics === true) {
      action.countInMetrics = true;
    }
    if (type === EmailRuleActionType.SET_STATUS && (item as { notifyTeam?: unknown }).notifyTeam === true) {
      action.notifyTeam = true;
    }
    if (type === EmailRuleActionType.ADD_COMMENT) {
      if (!action.value) throw new DomainValidationError('A comment action needs its text');
      if (action.value.length > MAX_COMMENT_TEXT) throw new DomainValidationError(`A comment action has at most ${MAX_COMMENT_TEXT} characters`);
    }
    if (type === EmailRuleActionType.NOTIFY) {
      const targets = parseNotifyTargets(action.value);
      if (targets.userIds.length + targets.departmentIds.length === 0) throw new DomainValidationError('A notify action needs somebody to tell');
    }
    return action;
  });
}
