import { AuditActorEntry } from './repositories/audit-actor.repository';

/** Someone who acted in the workspace as the audit log shows them. */
export interface AuditActorView {
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  /** Their role in the workspace now; null when they are not a member. */
  role: string | null;
  /** Still in the workspace. Not a member: they left, or acted from outside the team (see isSystemAdmin). */
  isMember: boolean;
  isSystemAdmin: boolean;
}

export function auditActorView(entry: AuditActorEntry): AuditActorView {
  return {
    userId: entry.userId,
    firstName: entry.firstName,
    lastName: entry.lastName,
    email: entry.email,
    role: entry.role ?? null,
    isMember: !!entry.role,
    isSystemAdmin: !!entry.isSystemAdmin,
  };
}

/** How a row names who acted: their name, or their email when they have none. */
export function auditActorName(actor: AuditActorView): string {
  return `${actor.firstName} ${actor.lastName}`.trim() || actor.email;
}
