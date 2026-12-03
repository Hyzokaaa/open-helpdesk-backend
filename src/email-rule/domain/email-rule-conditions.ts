import { DomainValidationError as ValidationError } from '../../shared/domain/errors';
import { EmailRuleConditionField } from './enums/email-rule-condition-field.enum';
import { EmailRuleOperator } from './enums/email-rule-operator.enum';

/** One test on the email: it passes when the field matches any of the values. */
export interface RuleCondition {
  field: EmailRuleConditionField;
  operator: EmailRuleOperator;
  values: string[];
}

/** A line of a rule: it passes when any of its conditions passes ("From is X, or Subject contains Y"). */
export interface RuleConditionLine {
  anyOf: RuleCondition[];
}

/** A set of lines: it passes when all its lines pass. A rule matches when any of its sets does. */
export interface RuleConditionSet {
  allOf: RuleConditionLine[];
}

/** What the email offers to the conditions. */
export interface EmailRuleContext {
  fromAddress: string;
  toAddresses: string[];
  subject: string;
}

export const MAX_CONDITION_SETS = 10;
export const MAX_LINES_PER_SET = 20;
export const MAX_CONDITIONS_PER_LINE = 50;
export const MAX_VALUES_PER_CONDITION = 200;
export const MAX_VALUE_LENGTH = 320;

const FIELDS = Object.values(EmailRuleConditionField) as string[];
const OPERATORS = Object.values(EmailRuleOperator) as string[];

/**
 * Whether the email matches the rule's conditions: any set whose every line has a condition
 * with a matching value. A rule without conditions matches every email, as it always has.
 */
export function conditionsMatch(sets: RuleConditionSet[], context: EmailRuleContext): boolean {
  if (sets.length === 0) return true;
  return sets.some((set) => set.allOf.every((line) => line.anyOf.some((condition) => conditionMatches(condition, context))));
}

function conditionMatches(condition: RuleCondition, context: EmailRuleContext): boolean {
  const target = fieldValue(condition.field, context);
  return condition.values.some((raw) => {
    const value = raw.toLowerCase();
    switch (condition.operator) {
      case EmailRuleOperator.CONTAINS: return target.includes(value);
      case EmailRuleOperator.EQUALS: return target === value;
      case EmailRuleOperator.STARTS_WITH: return target.startsWith(value);
      case EmailRuleOperator.ENDS_WITH: return target.endsWith(value);
      default: return false;
    }
  });
}

function fieldValue(field: EmailRuleConditionField, context: EmailRuleContext): string {
  switch (field) {
    case EmailRuleConditionField.FROM: return context.fromAddress.toLowerCase();
    case EmailRuleConditionField.SUBJECT: return context.subject.toLowerCase();
    case EmailRuleConditionField.TO: return context.toAddresses.join(' ').toLowerCase();
    default: return '';
  }
}

/**
 * The conditions as sent, checked and tidied: known fields and operators, values trimmed, blank
 * and repeated ones dropped, and within the limits. Throws when something cannot be kept.
 */
export function cleanConditionSets(raw: unknown): RuleConditionSet[] {
  if (!Array.isArray(raw)) throw new ValidationError('Conditions must be a list of condition sets');
  if (raw.length > MAX_CONDITION_SETS) throw new ValidationError(`A rule can have at most ${MAX_CONDITION_SETS} condition sets`);
  return raw.map((set) => {
    const lines = (set as { allOf?: unknown })?.allOf;
    if (!Array.isArray(lines) || lines.length === 0) throw new ValidationError('Each condition set needs at least one condition');
    if (lines.length > MAX_LINES_PER_SET) throw new ValidationError(`A condition set can have at most ${MAX_LINES_PER_SET} conditions`);
    return {
      allOf: lines.map((line) => {
        const conditions = (line as { anyOf?: unknown })?.anyOf;
        if (!Array.isArray(conditions) || conditions.length === 0) throw new ValidationError('Each condition needs a field, an operator and a value');
        if (conditions.length > MAX_CONDITIONS_PER_LINE) throw new ValidationError(`A group of alternatives ("Either of these") can have at most ${MAX_CONDITIONS_PER_LINE} rows`);
        return { anyOf: conditions.map(cleanCondition) };
      }),
    };
  });
}

function cleanCondition(raw: unknown): RuleCondition {
  const { field, operator, values } = (raw ?? {}) as { field?: unknown; operator?: unknown; values?: unknown };
  if (typeof field !== 'string' || !FIELDS.includes(field)) throw new ValidationError('Unknown condition field');
  if (typeof operator !== 'string' || !OPERATORS.includes(operator)) throw new ValidationError('Unknown condition operator');
  if (!Array.isArray(values)) throw new ValidationError('Condition values must be a list');
  const kept: string[] = [];
  for (const value of values) {
    if (typeof value !== 'string') throw new ValidationError('Condition values must be text');
    const trimmed = value.trim();
    if (!trimmed) continue;
    if (trimmed.length > MAX_VALUE_LENGTH) throw new ValidationError(`A condition value can have at most ${MAX_VALUE_LENGTH} characters`);
    if (!kept.some((k) => k.toLowerCase() === trimmed.toLowerCase())) kept.push(trimmed);
  }
  if (kept.length === 0) throw new ValidationError('Each condition needs at least one value');
  if (kept.length > MAX_VALUES_PER_CONDITION) throw new ValidationError(`A condition can have at most ${MAX_VALUES_PER_CONDITION} values`);
  return { field: field as EmailRuleConditionField, operator: operator as EmailRuleOperator, values: kept };
}

/** A condition as rules kept them before condition sets: one value, all of them required. */
export interface LegacyRuleCondition {
  field: EmailRuleConditionField;
  operator: EmailRuleOperator;
  value: string;
}

/**
 * Old flat conditions as a single set, one line each, so the rule matches exactly the same mail.
 * A blank value used to match every email (each text contains ""), so it simply drops out.
 */
export function conditionSetsFromLegacy(conditions: LegacyRuleCondition[]): RuleConditionSet[] {
  const lines = conditions
    .filter((c) => (c.value ?? '').trim() !== '')
    .map((c) => ({ anyOf: [{ field: c.field, operator: c.operator, values: [c.value.trim()] }] }));
  return lines.length > 0 ? [{ allOf: lines }] : [];
}

/** Whether stored or imported conditions still have the old flat shape. */
export function isLegacyConditions(raw: unknown): raw is LegacyRuleCondition[] {
  return Array.isArray(raw) && raw.some((c) => c && typeof c === 'object' && 'value' in c && !('allOf' in c));
}
