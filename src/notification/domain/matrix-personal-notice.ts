import { NoticeText } from './notice-kind';
import { LocalizedName } from '../../shared/domain/localized-name';

/** What a personal Matrix notice tells; the Matrix module words it in each user's language. */
export type MatrixPersonalNoticeKind =
  | 'ticket-created'
  /** A ticket nobody has was moved to a department of theirs. */
  | 'moved-to-department'
  | 'assigned'
  | 'unassigned'
  /** The ticket moved to a status that needs an owner, and has none. */
  | 'needs-assignee'
  | 'status-changed'
  | 'reopened'
  | 'comment'
  | 'mention'
  | 'unattended-reply'
  | 'transfer-request'
  | 'transfer-accepted'
  | 'transfer-rejected'
  | 'transfer-cancelled';

/**
 * The kinds that are the team's work: whoever is a customer of the workspace is never sent one, even
 * when a dispatcher names them (an agent who became a customer and still has the ticket, say).
 */
export const TEAM_ONLY_MATRIX_NOTICES: ReadonlySet<MatrixPersonalNoticeKind> = new Set<MatrixPersonalNoticeKind>([
  'moved-to-department', 'assigned', 'unassigned', 'needs-assignee', 'mention', 'unattended-reply',
  'transfer-request', 'transfer-accepted', 'transfer-rejected', 'transfer-cancelled',
]);

export interface MatrixPersonalNotice {
  kind: MatrixPersonalNoticeKind;
  /** What it tells is the team's (an internal note): never sent to a customer, whoever is named. */
  teamOnly?: boolean;
  /** Who did it, when the notice names them (a comment's author, who asks for a transfer). */
  actorName?: string;
  /** The department it was moved to, when that is what it tells. */
  departmentName?: string;
  /**
   * Behaviours, and the names of the statuses, read in each user's language (null: worded as the
   * behaviour). A reopening without them only says it was reopened, as its customer's email does.
   */
  oldStatus?: string;
  newStatus?: string;
  oldStatusName?: LocalizedName | null;
  newStatusName?: LocalizedName | null;
}

/** The users whose preferences ask for it on Matrix; the Matrix module sends it to each one's direct chat. */
export interface MatrixPersonalNoticeEvent extends MatrixPersonalNotice {
  userIds: string[];
  ticketId: string;
  workspaceSlug: string;
}

export const MATRIX_PERSONAL_NOTICE_EVENT = 'notification.matrix';

/**
 * A notice that is not about a ticket (a NoticeKind's), to the users who want it on Matrix: sent
 * on its own in each one's direct chat with the workspace's bot, or the installation's when it is
 * about no workspace. Already written in each language; the Matrix module picks the user's.
 */
export interface MatrixStandaloneNoticeEvent {
  /** The kind's key, for the logs. */
  kind: string;
  userIds: string[];
  workspaceId: string | null;
  icon: string;
  headline: NoticeText;
  action: NoticeText;
  /** The page in the app, from its root ("/dashboard/…"). */
  path: string;
  /** The ticket it is about, when it is about one: recorded with it. */
  ticket?: { id: string; name: string };
}

export const MATRIX_STANDALONE_NOTICE_EVENT = 'notification.matrix.standalone';
