import { EmailRule, RuleAction } from '../../../src/email-rule/domain/entities/email-rule';
import { EmailRuleRepository } from '../../../src/email-rule/domain/repositories/email-rule.repository';
import { EvaluateEmailRules } from '../../../src/email-rule/domain/services/email-rule-evaluate';
import { CreateEmailRule } from '../../../src/email-rule/domain/services/email-rule-create';
import { UpdateEmailRule } from '../../../src/email-rule/domain/services/email-rule-update';
import { RuleConditionSet, cleanConditionSets, conditionSetsFromLegacy, conditionsMatch } from '../../../src/email-rule/domain/email-rule-conditions';
import { EmailRuleConditionField as Field } from '../../../src/email-rule/domain/enums/email-rule-condition-field.enum';
import { EmailRuleOperator as Op } from '../../../src/email-rule/domain/enums/email-rule-operator.enum';
import { EmailRuleActionType as Act } from '../../../src/email-rule/domain/enums/email-rule-action-type.enum';
import { DomainValidationError } from '../../../src/shared/domain/errors';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';

class InMemoryRules implements EmailRuleRepository {
  rules: EmailRule[] = [];
  async create(rule: EmailRule) { this.rules.push(rule); }
  async update() { /* shared objects */ }
  async delete(id: string) { this.rules = this.rules.filter((r) => r.getId() !== id); }
  async findById(id: string) { return this.rules.find((r) => r.getId() === id) ?? null; }
  async findByWorkspaceId(workspaceId: string) { return this.rules.filter((r) => r.workspaceId === workspaceId); }
}

const cond = (field: Field, operator: Op, ...values: string[]) => ({ field, operator, values });
/** One set whose lines are each a list of alternatives. */
const where = (...lines: ReturnType<typeof cond>[][]): RuleConditionSet => ({ allOf: lines.map((anyOf) => ({ anyOf })) });

let position = 0;
function rule(name: string, conditions: RuleConditionSet[], actions: RuleAction[], extra: Partial<{ stopProcessing: boolean; isActive: boolean; mailboxIds: string[] }> = {}) {
  return new EmailRule({
    id: name, workspaceId: 'ws', name, position: position++, isActive: extra.isActive ?? true,
    stopProcessing: extra.stopProcessing ?? false, mailboxIds: extra.mailboxIds ?? [], conditions, actions,
  });
}

const email = (fromAddress: string, subject = '', to = 'support@acme-support.example') => ({ fromAddress, subject, toAddresses: [to] });

describe('Email rule conditions', () => {
  it('matches a line when any of its values matches, ignoring case', () => {
    const sets = [where([cond(Field.FROM, Op.STARTS_WITH, 'noreply@', 'robot@')])];
    expect(conditionsMatch(sets, email('Robot@contoso.example'))).toBe(true);
    expect(conditionsMatch(sets, email('jane@contoso.example'))).toBe(false);
  });

  it('needs every line of a set, and any alternative within a line: (From X or Subject Y) and To Z', () => {
    const sets = [where(
      [cond(Field.FROM, Op.EQUALS, 'billing@fabrikam.example'), cond(Field.SUBJECT, Op.CONTAINS, 'factura')],
      [cond(Field.TO, Op.EQUALS, 'abuse@acme-support.example')],
    )];
    expect(conditionsMatch(sets, email('someone@else.example', 'Factura 12', 'abuse@acme-support.example'))).toBe(true);
    expect(conditionsMatch(sets, email('billing@fabrikam.example', 'Hello', 'abuse@acme-support.example'))).toBe(true);
    expect(conditionsMatch(sets, email('billing@fabrikam.example', 'Factura', 'support@acme-support.example'))).toBe(false);
  });

  it('matches when any set matches: (A and B) or (C and D)', () => {
    const sets = [
      where([cond(Field.FROM, Op.ENDS_WITH, 'contoso.example')], [cond(Field.SUBJECT, Op.CONTAINS, 'outage')]),
      where([cond(Field.TO, Op.EQUALS, 'alerts@acme-support.example')], [cond(Field.SUBJECT, Op.CONTAINS, 'critical')]),
    ];
    expect(conditionsMatch(sets, email('ops@contoso.example', 'Outage in EU'))).toBe(true);
    expect(conditionsMatch(sets, email('x@y.example', 'CRITICAL disk', 'alerts@acme-support.example'))).toBe(true);
    expect(conditionsMatch(sets, email('ops@contoso.example', 'critical disk'))).toBe(false);
  });

  it('lets a rule without conditions match every email, as before', () => {
    expect(conditionsMatch([], email('anyone@example.com'))).toBe(true);
  });

  it('tidies what is sent: trims values, drops blank and repeated ones, and refuses what cannot be kept', () => {
    expect(cleanConditionSets([{ allOf: [{ anyOf: [{ field: 'from', operator: 'starts-with', values: [' noreply@ ', '', 'NOREPLY@', 'robot@'] }] }] }]))
      .toEqual([where([cond(Field.FROM, Op.STARTS_WITH, 'noreply@', 'robot@')])]);
    expect(() => cleanConditionSets([{ allOf: [{ anyOf: [{ field: 'from', operator: 'contains', values: ['  '] }] }] }])).toThrow(DomainValidationError);
    expect(() => cleanConditionSets([{ allOf: [{ anyOf: [{ field: 'body', operator: 'contains', values: ['x'] }] }] }])).toThrow(DomainValidationError);
    expect(() => cleanConditionSets([{ allOf: [] }])).toThrow(DomainValidationError);
    expect(() => cleanConditionSets({})).toThrow(DomainValidationError);
  });

  it('reads old flat conditions as one set of required lines, dropping the blank ones that matched anything', () => {
    expect(conditionSetsFromLegacy([
      { field: Field.FROM, operator: Op.ENDS_WITH, value: 'contoso.example' },
      { field: Field.SUBJECT, operator: Op.CONTAINS, value: '' },
      { field: Field.SUBJECT, operator: Op.CONTAINS, value: 'backup' },
    ])).toEqual([where([cond(Field.FROM, Op.ENDS_WITH, 'contoso.example')], [cond(Field.SUBJECT, Op.CONTAINS, 'backup')])]);
    expect(conditionSetsFromLegacy([{ field: Field.FROM, operator: Op.CONTAINS, value: '' }])).toEqual([]);
  });
});

describe('Several email rules on one email', () => {
  let repository: InMemoryRules;
  const evaluate = (e: ReturnType<typeof email>) => new EvaluateEmailRules(repository).execute(e, 'ws', 'mb-1');

  beforeEach(() => {
    position = 0;
    repository = new InMemoryRules();
    repository.rules = [
      rule('Automated senders', [where([cond(Field.FROM, Op.STARTS_WITH, 'noreply@', 'robot@')])], [
        { type: Act.ADD_TAGS, value: 'automated' }, { type: Act.SET_DEPARTMENT, value: 'support' },
      ]),
      rule('Contoso', [where([cond(Field.FROM, Op.ENDS_WITH, 'contoso.example')])], [
        { type: Act.SET_ORGANIZATION, value: 'contoso' }, { type: Act.SET_DEPARTMENT, value: 'monitoring' },
      ]),
      rule('Urgent subjects', [where([cond(Field.SUBJECT, Op.CONTAINS, 'urgent', 'critical')])], [
        { type: Act.SET_PRIORITY, value: 'high' }, { type: Act.ADD_TAGS, value: 'urgent,automated' },
      ]),
      rule('Spam', [where([cond(Field.SUBJECT, Op.CONTAINS, 'lottery')])], [{ type: Act.REJECT }]),
    ];
  });

  it('applies every matching rule top to bottom; a later rule overwrites what an earlier one set', async () => {
    const result = await evaluate(email('noreply@contoso.example', 'Backup failed'));
    expect(result).toMatchObject({ action: 'proceed', departmentId: 'monitoring', organizationId: 'contoso', tagIds: ['automated'] });
    expect(result.appliedRules.map((r) => r.name)).toEqual(['Automated senders', 'Contoso']);
  });

  it('adds up tags across rules without repeating them', async () => {
    const result = await evaluate(email('robot@contoso.example', 'CRITICAL: disk'));
    expect(result.tagIds).toEqual(['automated', 'urgent']);
    expect(result.priority).toBe('high');
    expect(result.appliedRules).toHaveLength(3);
  });

  it('stops after a matching rule with Stop here: what it set stays and the rules below do not run', async () => {
    repository.rules[0].stopProcessing = true;
    const result = await evaluate(email('noreply@contoso.example', 'urgent'));
    expect(result).toMatchObject({ departmentId: 'support', tagIds: ['automated'] });
    expect(result.organizationId).toBeUndefined();
    expect(result.priority).toBeUndefined();
    expect(result.appliedRules.map((r) => r.name)).toEqual(['Automated senders']);
  });

  it('keeps what each matching rule did and how many rules were checked, for the ticket activity', async () => {
    const result = await evaluate(email('robot@contoso.example', 'CRITICAL: disk'));
    expect(result.checked).toBe(repository.rules.length);
    expect(result.appliedRules.find((r) => r.name === 'Urgent subjects')?.actions).toEqual([Act.SET_PRIORITY, Act.ADD_TAGS]);
    expect(result.appliedRules.every((r) => !r.stopped)).toBe(true);
  });

  it('counts the rules checked when none matches', async () => {
    const result = await evaluate(email('jane@fabrikam.example', 'Hello'));
    expect(result.appliedRules).toEqual([]);
    expect(result.checked).toBe(repository.rules.length);
  });

  it('marks the rule that stopped the rest and keeps the status it set', async () => {
    repository.rules[0].stopProcessing = true;
    repository.rules[0].actions = [...repository.rules[0].actions, { type: Act.SET_STATUS, value: 'st-resolved' }];
    const result = await evaluate(email('noreply@contoso.example'));
    expect(result.checked).toBe(1);
    expect(result.appliedRules[0]).toMatchObject({ name: 'Automated senders', stopped: true, statusId: 'st-resolved' });
  });

  it('does not stop on a Stop here rule that does not match', async () => {
    repository.rules[0].stopProcessing = true;
    expect((await evaluate(email('jane@contoso.example'))).departmentId).toBe('monitoring');
  });

  it('follows the order: moving Contoso above Automated senders leaves the department of the latter', async () => {
    repository.rules[1].position = -1;
    expect((await evaluate(email('noreply@contoso.example'))).departmentId).toBe('support');
  });

  it('rejects on the spot and says which rule did it', async () => {
    const result = await evaluate(email('promo@lottery.example', 'You won the lottery, urgent'));
    expect(result.action).toBe('reject');
    expect(result.rejectedBy?.name).toBe('Spam');
  });

  it('skips inactive rules and rules limited to other mailboxes', async () => {
    repository.rules[1].isActive = false;
    repository.rules[0].mailboxIds = ['mb-other'];
    const result = await evaluate(email('noreply@contoso.example'));
    expect(result.appliedRules).toEqual([]);
    expect(result.departmentId).toBeUndefined();
  });
});

describe('Saving an email rule', () => {
  it('creates new rules letting the ones below run, with conditions and actions checked', async () => {
    const repository = new InMemoryRules();
    const created = await new CreateEmailRule(new FakeIdGenerator('r'), repository).execute({
      workspaceId: 'ws', name: 'Automated', mailboxIds: [],
      conditions: [{ allOf: [{ anyOf: [{ field: 'from', operator: 'starts-with', values: ['noreply@'] }] }] }],
      actions: [{ type: 'add-tags', value: 'automated' }],
    });
    expect(created.stopProcessing).toBe(false);
    await expect(new CreateEmailRule(new FakeIdGenerator('r'), repository).execute({
      workspaceId: 'ws', name: 'Bad', mailboxIds: [], conditions: [], actions: [{ type: 'delete-everything' }],
    })).rejects.toThrow(DomainValidationError);
  });

  it('refuses a rule without actions, on create and on update', async () => {
    const repository = new InMemoryRules();
    await expect(new CreateEmailRule(new FakeIdGenerator('r'), repository).execute({
      workspaceId: 'ws', name: 'Nothing', mailboxIds: [], conditions: [], actions: [],
    })).rejects.toThrow('Add at least one action');
    expect(repository.rules).toEqual([]);

    repository.rules = [rule('A', [], [{ type: Act.ADD_TAGS, value: 'x' }])];
    await expect(new UpdateEmailRule(repository).execute({ id: 'A', workspaceId: 'ws', actions: [] })).rejects.toThrow(DomainValidationError);
    expect(repository.rules[0].actions).toEqual([{ type: Act.ADD_TAGS, value: 'x' }]);
  });

  it('turns Stop here on and off', async () => {
    const repository = new InMemoryRules();
    repository.rules = [rule('A', [], [])];
    await new UpdateEmailRule(repository).execute({ id: 'A', workspaceId: 'ws', stopProcessing: true });
    expect(repository.rules[0].stopProcessing).toBe(true);
  });
});
