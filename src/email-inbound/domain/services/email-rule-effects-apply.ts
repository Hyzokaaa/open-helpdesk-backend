import { TeamRepository } from '../../../team/domain/repositories/team.repository';
import { ResolveAssigneePeople } from '../../../ticket/domain/services/ticket-assignee-people-resolve';
import { TicketAssignee, directAgentIds, isDirectAssignee, teamAssignee } from '../../../ticket/domain/ticket-assignees';
import { IdGenerator } from '../../../shared/domain/id-generator';
import { User } from '../../../user/domain/entities/user';
import { WorkspaceRole } from '../../../workspace/domain/enums/workspace-role.enum';
import { WorkspaceMemberRepository } from '../../../workspace/domain/repositories/workspace-member.repository';
import { FindDepartmentAgents } from '../../../department/domain/services/department-agents-find';
import { FeatureCheck, WorkspaceFeature } from '../../../workspace/domain/workspace-features';
import { CustomFieldDefinitionRepository } from '../../../custom-field/domain/repositories/custom-field-definition.repository';
import { ProjectRepository } from '../../../project/domain/repositories/project.repository';
import { TicketParticipantRepository } from '../../../ticket/domain/repositories/ticket-participant.repository';
import { TicketParticipant } from '../../../ticket/domain/entities/ticket-participant';
import { ParticipantRole } from '../../../ticket/domain/enums/participant-role.enum';
import { Ticket } from '../../../ticket/domain/entities/ticket';
import { WorkspaceTicketStatus } from '../../../ticket-status/domain/entities/workspace-ticket-status';
import { NoticeSender, SentNotice } from '../../../notification/domain/services/notice-send';
import { EMAIL_RULE_NOTICE, EMAIL_RULE_UNASSIGNED_NOTICE } from '../../../notification/domain/core-notice-kinds';
import { EmailRuleResult, AppliedEmailRule, CustomerSilence, TeamSilence } from '../../../email-rule/domain/services/email-rule-evaluate';
import { TicketCustomerNotice } from '../../../ticket/domain/enums/ticket-customer-notice.enum';
import { EmailRuleActionType } from '../../../email-rule/domain/enums/email-rule-action-type.enum';
import { ruleCustomFieldValue } from '../../../email-rule/domain/email-rule-custom-field-value';

const TEAM_ROLES = new Set<string>([WorkspaceRole.ADMIN, WorkspaceRole.SUPERVISOR, WorkspaceRole.AGENT]);

/** What the rules decided that the new ticket is born with, checked against the workspace. */
export interface TicketFromRules {
  /** Agents and teams that can take it; none when no rule assigns, or nobody it names still can. */
  assignees: TicketAssignee[];
  projectId: string | null;
  customFields: Record<string, unknown>;
  /** The rule that said no email about it goes to the customer side, if one did. */
  doNotEmail: AppliedEmailRule | null;
  /** What the rules' notifications turned off for the customer side (events and ways), and the first rule that did. */
  customerMuted: CustomerSilence | null;
}

/** What the rules did beyond the ticket's own fields, for its activity. */
export interface RuleEffects {
  participants?: string[];
  notified?: string[];
  /** How each of them was told, for the ticket's own notices; not kept in its activity. */
  noticeSent?: SentNotice;
  /** The rule that stopped emails on this ticket, and whether it flagged the sender for all their tickets. */
  emailsStopped?: AppliedEmailRule & { scope: 'ticket' | 'sender' };
  unassignedWork?: { statusId: string; statusName: string };
  /** Some of the customer side's emails held back (the confirmation, say), by the first rule that did. */
  customerMuted?: AppliedEmailRule & { muted: TicketCustomerNotice[] };
  /** What the rules' notifications turned off for the team (events and ways), named after the first rule. */
  teamSilenced?: TeamSilence;
  /** Actions the workspace has no use for now (EmailRuleActionType), left undone: it does not have what they set. */
  skippedActions?: EmailRuleActionType[];
}

/**
 * What email rules do around a ticket they shape: before it exists, the values it is born with
 * (only those that still belong to the workspace: a rule is never trusted to reach elsewhere) and
 * the sender's "no emails" flag; after, the followers, the people to tell, and the admins when a
 * work status was wanted with nobody to do it.
 */
export class ApplyEmailRuleEffects {
  constructor(
    private readonly idGenerator: IdGenerator,
    private readonly members: WorkspaceMemberRepository,
    private readonly departmentAgents: FindDepartmentAgents,
    private readonly customFields: CustomFieldDefinitionRepository,
    private readonly projects: ProjectRepository,
    private readonly participants: TicketParticipantRepository,
    private readonly notices: NoticeSender,
    private readonly features: FeatureCheck,
    /** Who has a ticket through a team (its department may assign one); left out, only the agents assigned by name. */
    private readonly people?: ResolveAssigneePeople,
    /** The workspace's teams; left out, a rule reaches no team. */
    private readonly teams?: TeamRepository,
  ) {}

  /** The values the ticket is born with, and the sender flagged when a rule says so. Call before the ticket exists. */
  async before(result: EmailRuleResult, workspaceId: string, sender: User): Promise<{ ticket: TicketFromRules; effects: RuleEffects }> {
    const effects: RuleEffects = {};
    const workspaceMembers = await this.members.findByWorkspaceId(workspaceId);
    const roleOf = new Map(workspaceMembers.map((m) => [m.userId, m.role as string]));

    const assignees: TicketAssignee[] = [];
    for (const a of result.assignees ?? []) {
      const usable = a.type === 'agent' ? TEAM_ROLES.has(roleOf.get(a.id) ?? '') : (await this.teamAgents(a.id, workspaceId)).length > 0;
      if (usable) assignees.push(a);
    }

    let projectId: string | null = null;
    if (result.projectId) {
      const project = await this.projects.findById(result.projectId);
      if (project && project.workspaceId === workspaceId) projectId = result.projectId;
    }

    const customFields: Record<string, unknown> = {};
    const setsFields = !!result.customFields && Object.keys(result.customFields).length > 0;
    if (setsFields && !(await this.features.isAvailable(workspaceId, WorkspaceFeature.CUSTOM_FIELDS))) {
      effects.skippedActions = [EmailRuleActionType.SET_CUSTOM_FIELD];
    } else if (setsFields) {
      const fields = new Map((await this.customFields.findByWorkspaceId(workspaceId)).map((f) => [f.getId(), f]));
      for (const [fieldId, raw] of Object.entries(result.customFields!)) {
        const field = fields.get(fieldId);
        const value = field ? ruleCustomFieldValue(field, raw) : null;
        if (value !== null) customFields[fieldId] = value;
      }
    }

    if (result.doNotEmail) effects.emailsStopped = { ...result.doNotEmail, scope: 'ticket' };
    if (!result.doNotEmail && result.customerMuted && result.customerMuted.muted !== 'all' && result.customerMuted.muted.length > 0) {
      effects.customerMuted = { ...result.customerMuted.rule, muted: result.customerMuted.muted };
    }
    if (result.teamSilenced) effects.teamSilenced = result.teamSilenced;
    // "Sender" flags the contact too; only a contact: someone of the team writing in keeps their own notices
    if (result.doNotEmailSender) {
      const member = workspaceMembers.find((m) => m.userId === sender.getId());
      if (member && member.role === WorkspaceRole.USER) {
        if (!member.emailsDisabled) {
          member.emailsDisabled = true;
          member.emailsDisabledReason = { by: 'rule', ruleId: result.doNotEmailSender.id, ruleName: result.doNotEmailSender.name };
          await this.members.update(member);
        }
        effects.emailsStopped = { ...result.doNotEmailSender, scope: 'sender' };
      }
    }

    return { ticket: { assignees, projectId, customFields, doNotEmail: result.doNotEmail ?? null, customerMuted: result.customerMuted ?? null }, effects };
  }

  /** Followers, the people to tell and the admins' warning. Call once the ticket exists, before it is announced. */
  async after(
    result: EmailRuleResult,
    ticket: Ticket,
    workspace: { id: string; slug: string },
    effects: RuleEffects,
    unassignedWork?: WorkspaceTicketStatus,
    /** The team's notice of the new ticket is off, or off on some way (born resolved quietly, or a rule's notifications): the assignee and followers may not hear of it. */
    teamSilenced = false,
  ): Promise<RuleEffects> {
    const path = `/dashboard/workspaces/${workspace.slug}/tickets/${ticket.getId()}`;
    const reference = { id: ticket.getId(), name: ticket.name };
    const workspaceMembers = await this.members.findByWorkspaceId(workspace.id);
    const roleOf = new Map(workspaceMembers.map((m) => [m.userId, m.role as string]));

    // Followers: members of the workspace only, never the reporter or the assignee, who already are in it
    const followers = (result.participantIds ?? []).filter((id) => roleOf.has(id) && id !== ticket.reporterId && !isDirectAssignee(ticket, id));
    for (const userId of followers) {
      if (await this.participants.exists(ticket.getId(), userId)) continue;
      await this.participants.add(new TicketParticipant({ id: this.idGenerator.create(), ticketId: ticket.getId(), userId, role: ParticipantRole.FOLLOWER }));
    }
    if (followers.length > 0) effects.participants = followers;

    // Notify: the team only; the assignee and followers are skipped while they hear of the new ticket
    // anyway, but not when its notices are silenced: everyone the rule names gets exactly one notice
    if (result.notify) {
      const ids = new Set(result.notify.userIds);
      for (const teamId of result.notify.teamIds) {
        for (const userId of await this.teamAgents(teamId, ticket.workspaceId)) ids.add(userId);
      }
      for (const departmentId of result.notify.departmentIds) {
        for (const userId of await this.departmentAgents.execute(departmentId)) ids.add(userId);
      }
      const have = new Set(this.people ? await this.people.execute(ticket.assignees, ticket.workspaceId) : directAgentIds(ticket));
      const hearsAnyway = (id: string) => !teamSilenced && (have.has(id) || followers.includes(id));
      const told = [...ids].filter((id) => TEAM_ROLES.has(roleOf.get(id) ?? '') && id !== ticket.reporterId && !hearsAnyway(id));
      if (told.length > 0) {
        effects.noticeSent = await this.notices.send({
          kind: EMAIL_RULE_NOTICE.key,
          workspace,
          userIds: told,
          data: { rule: result.notify.rules.map((r) => r.name).join(', '), ticket: ticket.name },
          path,
          ticket: reference,
          fromWorkspace: true,
        });
        effects.notified = told;
      }
    }

    if (unassignedWork) {
      await this.notices.send({
        kind: EMAIL_RULE_UNASSIGNED_NOTICE.key,
        workspace,
        data: { rule: result.statusRule?.name ?? '', ticket: ticket.name, status: unassignedWork.name },
        path,
        ticket: reference,
        fromWorkspace: true,
      });
      effects.unassignedWork = { statusId: unassignedWork.getId(), statusName: unassignedWork.name };
    }
    return effects;
  }

  /** The agents a team stands for in this workspace; nobody for one that is another's or was deleted. */
  private async teamAgents(teamId: string, workspaceId: string): Promise<string[]> {
    const team = this.teams ? await this.teams.findById(teamId) : null;
    if (!team || team.workspaceId !== workspaceId || !this.people) return [];
    return this.people.execute([teamAssignee(teamId)], workspaceId);
  }
}
