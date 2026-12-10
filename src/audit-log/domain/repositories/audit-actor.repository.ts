/**
 * Someone with entries in a workspace's audit log, as the log names them: also when they left the
 * workspace or never were in it (a system admin acting from outside the team).
 */
export interface AuditActorEntry {
  userId: string;
  firstName: string;
  lastName: string;
  email: string;
  /** Their role in the workspace now; null once they are no longer a member, or never were. */
  role: string | null;
  isSystemAdmin: boolean;
}

/** Reads who acted in a workspace, from its audit entries. */
export interface AuditActorRepository {
  /**
   * Those with entries in the workspace whose name or email holds the text, those starting with it
   * first; the current team before the other members, and these before who is no longer a member,
   * then by name. With nothing typed, the first ones in that order.
   */
  lookupActors(workspaceId: string, search: string, limit: number): Promise<AuditActorEntry[]>;
  /** These people as the log names them, whether or not they are still members. Unknown ids are left out. */
  findActors(workspaceId: string, userIds: string[]): Promise<AuditActorEntry[]>;
}
