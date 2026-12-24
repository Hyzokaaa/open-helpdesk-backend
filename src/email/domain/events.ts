import { TicketAssignee } from '../../ticket/domain/ticket-assignees';
import type { SentNotice } from '../../notification/domain/services/notice-send';

export interface TicketCreatedEvent {
  /** Came in while its workspace was suspended and the installation takes that mail quietly: the customer gets no confirmation. */
  withoutCustomerEmails?: boolean;
  ticketId: string;
  ticketName: string;
  priority: string;
  categoryId: string;
  reporterId: string;
  reporterName: string;
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  /** The reporter's portal link; every ticket has one. */
  portalToken: string;
  source?: 'ui' | 'email' | 'portal' | 'api';
  mailboxId?: string;
  /** The address of that mailbox the email was sent to (its own or an alias): replies go out from it. */
  receivedAddress?: string | null;
  /** Its department assigned it on arrival. Not in webhook payloads. */
  assignedByDepartment?: true;
  /** Named by its department's setting but left out because they asked for it. Not in webhook payloads. */
  departmentSkipped?: { type: 'agent' | 'team'; id: string }[];
  /** From old mail, imported by an admin or received before its mailbox was connected: its department's agents are not told of each one. Not in webhook payloads. */
  oldMail?: true;
  /** Whom an email rule's "notify" already told of it, and how: its department does not tell them again there. Not in webhook payloads. */
  toldByRule?: SentNotice;
}

export interface TicketAssignedEvent {
  ticketId: string;
  ticketName: string;
  /** Who it is assigned to now, and before: agents and teams. */
  assignees: TicketAssignee[];
  previousAssignees: TicketAssignee[];
  /** Who assigned it: nobody is told about an assignment they made to themselves */
  assignedById?: string | null;
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  /** The assignment also moved the status (a queued ticket assigned becomes pending). Not in webhook payloads. */
  statusChange?: { oldStatus: string; newStatus: string; oldStatusId: string; newStatusId: string };
  /** Set when a status change caused this assignment: its own event already tells both. Not in webhook payloads. */
  followsStatusChange?: boolean;
  /** The new assignee accepted a transfer: the previous one hears of it from the transfer itself. Not in webhook payloads. */
  fromTransfer?: boolean;
  /** A deleted team left it: told in the app only. Not in webhook payloads. */
  fromTeamDeletion?: boolean;
}

/**
 * An automatic message an email rule added to a new ticket: for the customer side only, as the
 * workspace's reply (the team already hears of the ticket itself).
 */
export interface AutomatedCommentEvent {
  ticketId: string;
  ticketName: string;
  ticketNumber?: string;
  commentId: string;
  commentContent: string;
  assignees: TicketAssignee[];
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  mailboxId?: string | null;
  ruleName: string;
}

export interface NewCommentEvent {
  /** Came in while its workspace was suspended and the installation takes that mail quietly: no email to the customer side. */
  withoutCustomerEmails?: boolean;
  ticketId: string;
  ticketName: string;
  ticketNumber?: string;
  commentId: string;
  authorId: string;
  authorName: string;
  commentContent: string;
  assignees: TicketAssignee[];
  mentionedUserIds: string[];
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  mailboxId?: string | null;
  /**
   * Written by a machine (an out-of-office reply, a bounce: see AutomaticEmailReason): only the team
   * hears of it, the customer side is never emailed about it.
   */
  automatic?: boolean;
  /** An internal note: only the team hears of it, the customer side never. */
  internal?: boolean;
}

export interface StatusChangedEvent {
  ticketId: string;
  ticketName: string;
  /** Behaviours (TicketStatus), as webhooks have always sent them. */
  oldStatus: string;
  newStatus: string;
  /** The workspace statuses. Not in webhook payloads yet. */
  oldStatusId: string;
  newStatusId: string;
  changedById: string;
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  /** Set when the change only follows another one people were already told about (an assignment). */
  quiet?: boolean;
  /** The status change also moved the assignee (to work takes, to the queue lets go). Not in webhook payloads. */
  assigneeChange?: { assignees: TicketAssignee[]; previousAssignees?: TicketAssignee[] };
  /** The public name of the status it left, when that one was deleted and cannot be looked up. Not in webhook payloads as such. */
  formerStatusName?: string;
}

/** A closed ticket taken back to work: by the team with a reason, or by the requester from the portal. */
export interface TicketReopenedEvent {
  /** Came in while its workspace was suspended and the installation takes that mail quietly: no email to the customer side. */
  withoutCustomerEmails?: boolean;
  ticketId: string;
  ticketName: string;
  oldStatus: string;
  newStatus: string;
  /** The workspace statuses. Not in webhook payloads yet. */
  oldStatusId: string;
  newStatusId: string;
  reopenedById: string;
  byRequester: boolean;
  reason: string;
  /** Seen by the team only: never sent to the requester. */
  note: string;
  previousResolvedById: string | null;
  assignees: TicketAssignee[];
  reopenCount: number;
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
}

export interface TransferRequestCreatedEvent {
  requestId: string;
  ticketId: string;
  ticketName: string;
  requesterId: string;
  requesterName: string;
  targetUserId: string;
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  expiresAt: Date;
}

export interface TransferRequestResolvedEvent {
  requestId: string;
  ticketId: string;
  ticketName: string;
  requesterId: string;
  targetUserId: string;
  resolution: 'accepted' | 'rejected' | 'cancelled';
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
}

/** A ticket went past one of its workspace's SLA targets (ticket.slaBreached), found by the periodic check. */
export interface TicketSlaBreachedEvent {
  ticketId: string;
  workspaceId: string;
  target: 'first-response' | 'resolution';
  targetHours: number;
}

/** One edited ticket field. Reference fields (and tags) also carry their display names when known. */
export interface TicketFieldChange {
  field: 'name' | 'description' | 'priority' | 'categoryId' | 'departmentId' | 'organizationId' | 'projectId' | 'tagIds' | 'customFields';
  before: unknown;
  after: unknown;
  beforeLabel?: string;
  afterLabel?: string;
}

/** Emitted after a ticket edit that changed at least one field. Consumed by webhooks only. */
export interface TicketUpdatedEvent {
  ticketId: string;
  ticketNumber: string;
  ticketName: string;
  updatedById: string;
  changes: TicketFieldChange[];
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
}

/**
 * A ticket was moved to another department (never when it is left without one), sent once the
 * department had its chance to assign it. Only for our own notices: integrations read the change
 * in ticket.updated.
 */
export interface TicketMovedToDepartmentEvent {
  ticketId: string;
  departmentId: string;
  movedById: string;
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
}

export const TICKET_MOVED_TO_DEPARTMENT_EVENT = 'ticket.movedToDepartment';

/** Emitted after a ticket was deleted (soft delete). Consumed by webhooks only. */
export interface TicketDeletedEvent {
  ticketId: string;
  ticketNumber: string;
  ticketName: string;
  deletedById: string;
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
}

/**
 * A workspace was deleted, restored, or is about to be purged. Consumed by email only: its owner
 * and admins are told what happened and until when it can be undone.
 */
/** A verified custom domain stopped pointing to the installation (workspace.custom-domain-failing / -distrusted). */
export interface CustomDomainCheckEvent {
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  domain: string;
  /** When the checks started failing, ISO. */
  failingSince: string;
}

export interface WorkspaceLifecycleEvent {
  workspaceId: string;
  workspaceName: string;
  workspaceSlug: string;
  accountId: string | null;
  /** When it will be (or would have been) erased; null after a restore. */
  purgeAt: string | null;
  actorUserId: string | null;
}
