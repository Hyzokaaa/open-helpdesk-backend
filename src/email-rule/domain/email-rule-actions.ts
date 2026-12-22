import { TicketAssignee, agentAssignee, directAgentIds, normalizeAssignees, teamAssignee } from '../../ticket/domain/ticket-assignees';
import { DomainValidationError } from '../../shared/domain/errors';
import { EmailRuleActionType } from './enums/email-rule-action-type.enum';
import { EmailRuleNotifications, LEGACY_NOTIFICATIONS, NotificationSettings } from './enums/email-rule-notifications.enum';
import { RuleAction } from './entities/email-rule';
import { ALL_CUSTOMER_CHANNELS, CustomerNoticeChannel, parseCustomerChannels, parseMutedNotices } from '../../ticket/domain/customer-notices';
import { ALL_TEAM_CHANNELS, parseTeamNotices } from '../../ticket/domain/team-notices';
import { TicketTeamNotice } from '../../ticket/domain/enums/ticket-team-notice.enum';
import { TicketCustomerNotice } from '../../ticket/domain/enums/ticket-customer-notice.enum';

export const MAX_ACTIONS = 20;
const TYPES = Object.values(EmailRuleActionType) as string[];

/** Actions that carry no value: they only say something happens. */
const TEAM_PREFIX = 'team:';
const WITHOUT_VALUE = new Set<string>([EmailRuleActionType.REJECT]);

const LEGACY_VALUES = Object.values(EmailRuleNotifications) as string[];

/** A notifications action holding these settings, in the shape it is stored in. */
function notificationsAction(settings: NotificationSettings): RuleAction {
  const customer = cleanCustomerSide(settings.customerMuted, settings.customerChannels);
  const team = parseTeamNotices(settings.teamMuted, settings.teamChannels);
  return {
    type: EmailRuleActionType.NOTIFICATIONS,
    customerMuted: customer.muted,
    customerChannels: customer.mutedChannels,
    teamMuted: team.muted,
    teamChannels: team.mutedChannels,
  };
}

/** The customer side's events and ways, checked. Every way off is every event off: there is nothing left to tell by. */
function cleanCustomerSide(rawMuted: unknown, rawChannels: unknown): { muted: TicketCustomerNotice[] | 'all'; mutedChannels: CustomerNoticeChannel[] } {
  const mutedChannels = parseCustomerChannels(rawChannels ?? []);
  const muted = parseMutedNotices(rawMuted ?? []);
  if (muted === 'all' || mutedChannels.length === ALL_CUSTOMER_CHANNELS.length) return { muted: 'all', mutedChannels: [] };
  return { muted, mutedChannels };
}

/**
 * Rules as they were saved before, in today's shape, both when saved again and when read back:
 * a do-not-email action for only its ticket (before 1.44) is a notifications action that stops
 * the customer side's emails; a notifications action with one of its first four values holds the
 * settings that value meant.
 */
function fromLegacy(action: RuleAction): RuleAction {
  if (action.type === EmailRuleActionType.DO_NOT_EMAIL && action.value !== 'sender') {
    return notificationsAction(LEGACY_NOTIFICATIONS[EmailRuleNotifications.TEAM_ONLY]);
  }
  if (action.type !== EmailRuleActionType.NOTIFICATIONS) return action;
  if (LEGACY_VALUES.includes(action.value ?? '') && action.customerMuted === undefined && action.teamMuted === undefined) {
    return notificationsAction(LEGACY_NOTIFICATIONS[action.value as EmailRuleNotifications]);
  }
  const draft = action as RuleAction & { teamUntil?: string };
  if (draft.teamUntil !== undefined) return fromDraft(draft);
  return action;
}

/**
 * A shape that only ever lived on development machines (never released): the team's muted list
 * held ways, with how long beside it. Read as the nearest of today's settings.
 */
function fromDraft(action: RuleAction & { teamUntil?: string }): RuleAction {
  const ways = action.teamMuted as unknown;
  const everyWay = ways === 'all' || (Array.isArray(ways) && ALL_TEAM_CHANNELS.every((c) => ways.includes(c)));
  const someWays = Array.isArray(ways) ? ALL_TEAM_CHANNELS.filter((c) => ways.includes(c)) : [];
  const customer = action.customerMuted === 'all' ? LEGACY_NOTIFICATIONS[EmailRuleNotifications.TEAM_ONLY] : { customerMuted: action.customerMuted ?? [], customerChannels: [] };
  return notificationsAction({
    customerMuted: customer.customerMuted,
    customerChannels: customer.customerChannels,
    teamMuted: everyWay ? (action.teamUntil === 'handled' ? 'all' : [TicketTeamNotice.CREATED]) : [],
    teamChannels: everyWay ? [] : someWays,
  });
}

/** A rule's saved actions in today's shape. */
export function actionsFromLegacy(actions: RuleAction[]): RuleAction[] {
  return actions.map(fromLegacy);
}

/** What a notifications action turns off; a broken one turns off nothing. */
export function notificationSettingsOf(action: RuleAction): NotificationSettings {
  const read = fromLegacy(action);
  return {
    customerMuted: read.customerMuted ?? [],
    customerChannels: read.customerChannels ?? [],
    teamMuted: read.teamMuted ?? [],
    teamChannels: read.teamChannels ?? [],
  };
}

/** A notifications action as sent: one of the old values, or the settings, each checked. */
function cleanNotifications(item: Record<string, unknown>, value: string): RuleAction {
  if (item.customerMuted === undefined && item.teamMuted === undefined) {
    if (!LEGACY_VALUES.includes(value)) throw new DomainValidationError('Notifications needs what is turned off: customerMuted and teamMuted');
    return notificationsAction(LEGACY_NOTIFICATIONS[value as EmailRuleNotifications]);
  }
  if (item.teamUntil !== undefined) return fromDraft(item as unknown as RuleAction & { teamUntil?: string });
  const customer = cleanCustomerSide(item.customerMuted, item.customerChannels);
  const team = parseTeamNotices(item.teamMuted ?? [], item.teamChannels);
  return notificationsAction({ customerMuted: customer.muted, customerChannels: customer.mutedChannels, teamMuted: team.muted, teamChannels: team.mutedChannels });
}

/** The targets of a notify action: agents, teams and departments. */
export interface NotifyTargets {
  userIds: string[];
  teamIds: string[];
  departmentIds: string[];
}

/** "user:<id>,team:<id>,department:<id>" read back; unknown prefixes are left out. */
export function parseNotifyTargets(value: string | undefined): NotifyTargets {
  const targets: NotifyTargets = { userIds: [], teamIds: [], departmentIds: [] };
  for (const item of (value ?? '').split(',').map((v) => v.trim()).filter(Boolean)) {
    const [kind, id] = [item.slice(0, item.indexOf(':')), item.slice(item.indexOf(':') + 1)];
    if (!id) continue;
    if (kind === 'user' && !targets.userIds.includes(id)) targets.userIds.push(id);
    if (kind === 'team' && !targets.teamIds.includes(id)) targets.teamIds.push(id);
    if (kind === 'department' && !targets.departmentIds.includes(id)) targets.departmentIds.push(id);
  }
  return targets;
}

/** Who an assign action gives the ticket to: agents by their bare id (as rules always saved them) and "team:<id>". */
export function parseAssignTargets(value: string | undefined): TicketAssignee[] {
  return normalizeAssignees(idList(value).map((item) => (item.startsWith(TEAM_PREFIX) ? teamAssignee(item.slice(TEAM_PREFIX.length)) : agentAssignee(item))).filter((a) => !!a.id));
}

/** The same, as the action stores it. */
export function assignValue(assignees: readonly TicketAssignee[]): string {
  return assignees.map((a) => (a.type === 'team' ? `${TEAM_PREFIX}${a.id}` : a.id)).join(',');
}

/** The people the actions point at: the agents assigned, the followers and those told. */
export function actionPeople(actions: RuleAction[]): string[] {
  return actions.flatMap((a) => {
    if (a.type === EmailRuleActionType.ASSIGN_TO) return directAgentIds({ assignees: parseAssignTargets(a.value) });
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
      // Without a scope, or with "ticket", it is the narrow one of before: only the ticket the email opens
      if (!action.value || action.value === 'ticket') return fromLegacy(action);
      if (action.value !== 'sender') throw new DomainValidationError('Do not email takes "sender"');
    }
    if (type === EmailRuleActionType.NOTIFICATIONS) return cleanNotifications(item as Record<string, unknown>, action.value ?? '');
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
      if (targets.userIds.length + targets.teamIds.length + targets.departmentIds.length === 0) throw new DomainValidationError('A notify action needs somebody to tell');
    }
    return action;
  });
}
