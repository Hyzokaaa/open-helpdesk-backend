import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { RuleAction } from '../../../domain/entities/email-rule';
import { EmailRuleActionType } from '../../../domain/enums/email-rule-action-type.enum';
import { EmailRuleReferences } from '../../../domain/repositories/email-rule-references';
import { idList, parseNotifyTargets } from '../../../domain/email-rule-actions';
import { ruleCustomFieldValue } from '../../../domain/email-rule-custom-field-value';
import { TicketPriority } from '../../../../ticket/domain/enums/ticket-priority.enum';
import { TicketStatus } from '../../../../ticket/domain/enums/ticket-status.enum';

const TEAM_ROLES = ['admin', 'supervisor', 'agent'];

/** The tables an action's ids live in, with what makes a row usable. */
const TABLES: Partial<Record<EmailRuleActionType, { table: string; where: string; what: string }>> = {
  [EmailRuleActionType.SET_ORGANIZATION]: { table: 'organizations', where: '"deletedAt" IS NULL', what: 'organization' },
  [EmailRuleActionType.SET_DEPARTMENT]: { table: 'departments', where: '"deletedAt" IS NULL', what: 'department' },
  [EmailRuleActionType.SET_CATEGORY]: { table: 'ticket_categories', where: 'TRUE', what: 'category' },
  [EmailRuleActionType.SET_PROJECT]: { table: 'projects', where: '"deletedAt" IS NULL', what: 'project' },
  [EmailRuleActionType.ADD_TAGS]: { table: 'tags', where: 'TRUE', what: 'tag' },
  // A rule cannot resolve a ticket the moment it arrives: it would count as solved in no time
  [EmailRuleActionType.SET_STATUS]: { table: 'ticket_statuses', where: `"isActive" AND behaviour <> '${TicketStatus.RESOLVED}'`, what: 'status (active, and not a resolved one)' },
};

@Injectable()
export class TypeOrmEmailRuleReferences implements EmailRuleReferences {
  constructor(private readonly dataSource: DataSource) {}

  async problems(workspaceId: string, actions: RuleAction[]): Promise<string[]> {
    const problems: string[] = [];
    for (const action of actions) {
      const table = TABLES[action.type];
      if (table) {
        const ids = action.type === EmailRuleActionType.ADD_TAGS ? idList(action.value) : [action.value ?? ''];
        const missing = await this.missing(table.table, table.where, workspaceId, ids);
        if (missing.length > 0) problems.push(`Unknown ${table.what} in "${action.type}": ${missing.join(', ')}`);
        continue;
      }
      switch (action.type) {
        case EmailRuleActionType.SET_PRIORITY:
          if (!Object.values(TicketPriority).includes(action.value as TicketPriority)) problems.push(`Unknown priority "${action.value}"`);
          break;
        case EmailRuleActionType.ASSIGN_TO:
          if ((await this.missingMembers(workspaceId, [action.value ?? ''], true)).length > 0) problems.push(`The assignee is not on this workspace's team: ${action.value}`);
          break;
        case EmailRuleActionType.ADD_PARTICIPANTS: {
          const ids = idList(action.value);
          if (ids.length === 0) problems.push('Add participants needs somebody');
          const missing = await this.missingMembers(workspaceId, ids, false);
          if (missing.length > 0) problems.push(`Participants who are not members of this workspace: ${missing.join(', ')}`);
          break;
        }
        case EmailRuleActionType.NOTIFY: {
          const targets = parseNotifyTargets(action.value);
          const users = await this.missingMembers(workspaceId, targets.userIds, true);
          if (users.length > 0) problems.push(`Only the team can be notified, not: ${users.join(', ')}`);
          const departments = targets.departmentIds.length > 0 ? await this.missing('departments', '"deletedAt" IS NULL', workspaceId, targets.departmentIds) : [];
          if (departments.length > 0) problems.push(`Unknown department to notify: ${departments.join(', ')}`);
          break;
        }
        case EmailRuleActionType.SET_CUSTOM_FIELD: {
          const rows: { type: string; options: string[] | null }[] = await this.dataSource.query(
            `SELECT type, options FROM custom_field_definitions WHERE id = $1 AND "workspaceId" = $2`,
            [action.fieldId, workspaceId],
          );
          if (rows.length === 0) problems.push(`Unknown custom field: ${action.fieldId}`);
          else if (ruleCustomFieldValue(rows[0], action.value) === null) problems.push(`"${action.value}" is not a valid value for that custom field`);
          break;
        }
      }
    }
    return problems;
  }

  private async missing(table: string, where: string, workspaceId: string, ids: string[]): Promise<string[]> {
    const wanted = ids.filter(Boolean);
    if (wanted.length === 0) return ['(none chosen)'];
    const rows: { id: string }[] = await this.dataSource.query(
      `SELECT id FROM ${table} WHERE "workspaceId" = $1 AND id = ANY($2) AND ${where}`,
      [workspaceId, wanted],
    );
    const found = new Set(rows.map((r) => r.id));
    return wanted.filter((id) => !found.has(id));
  }

  private async missingMembers(workspaceId: string, userIds: string[], teamOnly: boolean): Promise<string[]> {
    const wanted = userIds.filter(Boolean);
    if (wanted.length === 0) return [];
    const rows: { userId: string }[] = await this.dataSource.query(
      `SELECT "userId" FROM workspace_members WHERE "workspaceId" = $1 AND "userId" = ANY($2)${teamOnly ? ' AND role = ANY($3)' : ''}`,
      teamOnly ? [workspaceId, wanted, TEAM_ROLES] : [workspaceId, wanted],
    );
    const found = new Set(rows.map((r) => r.userId));
    return wanted.filter((id) => !found.has(id));
  }
}
