/*
 * Who a ticket is assigned to: agents and teams, each at most once, in the order they were added.
 * Assigned means working on it: an agent directly, or through a team every member of which has it.
 * These helpers read and change the list; who the members of a team are is not known here.
 */

export type TicketAssigneeType = 'agent' | 'team';

export interface TicketAssignee {
  type: TicketAssigneeType;
  id: string;
}

export const agentAssignee = (id: string): TicketAssignee => ({ type: 'agent', id });
export const teamAssignee = (id: string): TicketAssignee => ({ type: 'team', id });

/** Assignees from a list of agents, as most callers and tests start from. */
export function agentAssignees(...ids: (string | null | undefined)[]): TicketAssignee[] {
  return [...new Set(ids.filter((id): id is string => !!id))].map(agentAssignee);
}

/** The list without repeats, in its order. */
export function normalizeAssignees(assignees: TicketAssignee[]): TicketAssignee[] {
  const seen = new Set<string>();
  return assignees.filter((a) => {
    const key = `${a.type}:${a.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

interface WithAssignees {
  assignees: TicketAssignee[];
}

export function hasAssignees(ticket: WithAssignees): boolean {
  return ticket.assignees.length > 0;
}

/** The agents assigned directly, without those who have it through a team. */
export function directAgentIds(ticket: WithAssignees): string[] {
  return ticket.assignees.filter((a) => a.type === 'agent').map((a) => a.id);
}

export function assignedTeamIds(ticket: WithAssignees): string[] {
  return ticket.assignees.filter((a) => a.type === 'team').map((a) => a.id);
}

/** Whether this agent is assigned directly (a team of theirs does not count). */
export function isDirectAssignee(ticket: WithAssignees, userId: string | null | undefined): boolean {
  return !!userId && ticket.assignees.some((a) => a.type === 'agent' && a.id === userId);
}

/** Whether two lists name the same assignees, whatever the order. */
export function sameAssignees(a: TicketAssignee[], b: TicketAssignee[]): boolean {
  const key = (x: TicketAssignee) => `${x.type}:${x.id}`;
  const left = new Set(a.map(key));
  const right = new Set(b.map(key));
  return left.size === right.size && [...left].every((k) => right.has(k));
}

/** What changed from one list to another: who was added and who taken out. */
export function assigneeChanges(before: TicketAssignee[], after: TicketAssignee[]): { added: TicketAssignee[]; removed: TicketAssignee[] } {
  const key = (x: TicketAssignee) => `${x.type}:${x.id}`;
  const was = new Set(before.map(key));
  const is = new Set(after.map(key));
  return { added: after.filter((x) => !was.has(key(x))), removed: before.filter((x) => !is.has(key(x))) };
}

/**
 * The list after a transfer from one agent to another: the one who hands it over is replaced where
 * they were; when they were not assigned directly (who created it hands it on) the other is added.
 */
export function transferAssignees(assignees: TicketAssignee[], fromUserId: string, toUserId: string): TicketAssignee[] {
  const replaced = assignees.map((a) => (a.type === 'agent' && a.id === fromUserId ? agentAssignee(toUserId) : a));
  const handedOver = assignees.some((a) => a.type === 'agent' && a.id === fromUserId);
  return normalizeAssignees(handedOver ? replaced : [...assignees, agentAssignee(toUserId)]);
}
