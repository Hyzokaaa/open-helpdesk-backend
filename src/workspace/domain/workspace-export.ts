export interface WorkspaceExportUser {
  /** Source user id, so ids carried in the file (mentions, audit) can be mapped. Since 1.14. */
  id?: string;
  email: string;
  firstName: string;
  lastName: string;
  /** Null for a user the history refers to who is not a member (since 1.14); not added as a member. */
  role: string | null;
  /** False for an account deactivated in the source. Since 1.15; absent means active. */
  isActive?: boolean;
  /** Source organization of the membership. Since 1.15. */
  organizationId?: string | null;
  /** The workspace stopped emailing this member (a contact), and who did. Since 1.41. */
  emailsDisabled?: boolean;
  emailsDisabledReason?: { by: 'rule'; ruleId: string; ruleName: string } | { by: 'admin'; userId: string; userName: string } | null;
}

/**
 * A file carried inside the .ohd archive (format 2), next to the JSON. Since 1.16.
 * `file` is the archive path (`files/<id>`), never a storage key; null when the file was missing
 * from storage at export time, or for files upgraded from an older export, which carried none.
 */
export interface WorkspaceExportFile {
  file: string | null;
  fileName: string;
  mimeType: string;
  size: number | null;
}

/** A file the export should have carried but storage did not have. Since 1.16. */
export interface WorkspaceExportMissingFile {
  kind: 'attachment' | 'organization-logo' | 'organization-icon' | 'workspace-logo' | 'workspace-icon';
  /** The attachment or organization id; the workspace has none in the file. */
  id: string | null;
  fileName: string;
}

/** Since 1.15. */
export interface WorkspaceExportOrganization {
  id: string;
  /** Identity across workspaces: the id this entity had where it was first created. Since 1.17. */
  originId?: string;
  name: string;
  description: string | null;
  notes: string | null;
  domains: string[];
  /** Short code, unique in the workspace; null or absent when it has none. Since 1.41. */
  reference?: string | null;
  createdAt: string;
  /** The logo image, null when the organization has none. Since 1.16. */
  logoFile?: WorkspaceExportFile | null;
  /** The square icon, null when it has none. Since 1.44. */
  iconFile?: WorkspaceExportFile | null;
}

/** Since 1.15. Soft-deleted departments are not exported. */
export interface WorkspaceExportDepartment {
  id: string;
  /** Identity across workspaces: the id this entity had where it was first created. Since 1.17. */
  originId?: string;
  name: string;
  description: string | null;
  memberEmails: string[];
  /** Source team ids, resolved against `teams`: their agents count as the department's. Since 1.45. */
  teamIds?: string[];
  /** Who its new tickets go to, named as a ticket's assignees are. Since 1.45. */
  newTicketAssignees?: WorkspaceExportTicketAssignee[];
  createdAt: string;
}

export type WorkspaceExportTicketAssignee = { type: 'agent'; email: string } | { type: 'team'; teamId: string };

/** Since 1.45. Soft-deleted teams are not exported. */
export interface WorkspaceExportTeam {
  id: string;
  /** Identity across workspaces: the id this entity had where it was first created. */
  originId?: string;
  name: string;
  description: string | null;
  memberEmails: string[];
  createdAt: string;
}

export interface WorkspaceExportTag {
  id: string;
  /** Identity across workspaces: the id this entity had where it was first created. Since 1.17. */
  originId?: string;
  name: string;
  color: string | null;
  createdAt: string;
}

export interface WorkspaceExportCategory {
  id: string;
  /** Identity across workspaces: the id this entity had where it was first created. Since 1.17. */
  originId?: string;
  name: string;
  /** The language the name is written in, and what it is called in others. Since 1.41. */
  nameLanguage?: string | null;
  translations?: Record<string, string>;
  slug: string;
  color: string;
  createdAt: string;
}

/** Since 1.15. Soft-deleted projects are not exported. */
export interface WorkspaceExportProject {
  id: string;
  /** Identity across workspaces: the id this entity had where it was first created. Since 1.17. */
  originId?: string;
  name: string;
  description: string | null;
  /** Slugs of the ticket categories linked to the project, resolved like a ticket's category. */
  categorySlugs: string[];
  createdAt: string;
}

export interface WorkspaceExportTicket {
  id: string;
  /** Identity across workspaces: the id this entity had where it was first created. Since 1.17. */
  originId?: string;
  name: string;
  description: string;
  priority: string;
  status: string;
  /** Slug of the ticket's category, resolved against `categories` (and the target workspace) on import. */
  category: string | null;
  reporterEmail: string;
  /** Before 1.45 its one assignee; newer files carry `assignees` and leave this out. */
  assigneeEmail?: string | null;
  /** Who it is assigned to: agents by email, teams by their id in `teams`. Since 1.45. */
  assignees?: WorkspaceExportTicketAssignee[];
  ticketNumber: number;
  /** The reference the ticket shows in the source (1.21+); kept on import unless the target already uses it. */
  reference: string;
  customFields: Record<string, unknown>;
  discardReason: string | null;
  /**
   * Files before core 1.34 carry the reporter's portal link. It was never imported and is no
   * longer exported: a link opens tickets of the instance that made it, and the target creates
   * each person's own link the first time it emails them.
   */
  portalToken?: string | null;
  firstResponseAt: string | null;
  resolvedAt: string | null;
  resolvedByEmail: string | null;
  firstResponseBreached: boolean;
  resolutionBreached: boolean;
  tagIds: string[];
  /** Source organization id, resolved against `organizations`. Since 1.15. */
  organizationId?: string | null;
  /** Source department id, resolved against `departments`. Since 1.15. */
  departmentId?: string | null;
  /** Source project id, resolved against `projects`. Since 1.15. */
  projectId?: string | null;
  /** Since 1.15; absent in older files, which import as 'ui'. */
  source?: string;
  /** Origin id of the ticket's mailbox, resolved against `mailboxes`. Since 1.18. */
  mailboxOriginId?: string | null;
  registeredByEmail?: string | null;
  originDate?: string | null;
  descriptionEditedAt?: string | null;
  /** Since 1.38: the first resolution, kept through reopens. */
  firstResolvedAt?: string | null;
  /** Since 1.38. */
  reopenCount?: number;
  /** Since 1.38: the last reopen, its people by email. */
  lastReopen?: {
    byEmail: string | null;
    at: string;
    reason: string;
    note: string;
    fromStatus: string;
    previousResolvedByEmail: string | null;
    previousResolvedAt: string | null;
  } | null;
  /** Source id of its workspace status, resolved against `ticketStatuses`; absent before 1.41 (the behaviour's default applies). */
  statusId?: string;
  /** Since 1.41: the SLA clock stopped while the ticket waits, and how long it was stopped before. */
  slaPausedAt?: string | null;
  slaPausedSeconds?: number;
  /** Since 1.43: an email rule resolved it on arrival and it is left out of the reports. Absent: it counts. */
  excludedFromMetrics?: boolean;
  /**
   * Since 1.41: which emails its customer side does not get (CustomerNotices). Absent in older
   * files: nothing muted, unless `emailsDisabled` (a rule stopped them all) says otherwise.
   */
  customerNotices?: { muted: string[] | 'all'; mutedChannels?: string[]; setBy?: { by: string; label?: string; id?: string; at: string } };
  /**
   * Since 1.44: what the team does not hear of it (TeamNotices). Absent in older files: nothing
   * held back.
   */
  teamNotices?: { muted: string[] | 'all'; mutedChannels: string[]; setBy?: { by: string; label?: string; id?: string; at: string } };
  /** Files made between 1.33 and 1.40 never carried it; kept only to read such a file if one has it. */
  emailsDisabled?: boolean;
  /** The address of its mailbox the opening email was sent to. Since 1.41. */
  receivedAddress?: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  /** When a person last acted on it. Since 1.43; an older file takes its creation. */
  lastActivityAt?: string | null;
}

/** A status of the workspace's tickets. Since 1.41. */
export interface WorkspaceExportTicketStatus {
  id: string;
  /** What its tickets do (open, pending, in-progress, waiting, resolved, discarded); never changes. */
  behaviour: string;
  /** Null only in an older file, for a built-in status nobody renamed. */
  name: string | null;
  /** The language the name is written in, and what it is called in others: a built-in status nobody renamed has them. */
  nameLanguage?: string | null;
  translations?: Record<string, string>;
  color: string;
  position: number;
  isDefault: boolean;
  isActive: boolean;
  /** One every workspace starts with: it maps onto the target's built-in status of its behaviour. */
  isSystem: boolean;
}

export interface WorkspaceExportComment {
  id: string;
  /** Identity across workspaces: the id this entity had where it was first created. Since 1.17. */
  originId?: string;
  content: string;
  ticketId: string;
  /** Null if the author no longer exists (such a comment cannot be imported), or for an automatic message. */
  authorEmail: string | null;
  /** The email rule that wrote an automatic message, which has no author. Since 1.43. */
  automatedBy?: { ruleId: string; ruleName: string } | null;
  /** An internal note, for the team only. Since 1.44; absent, a reply. */
  internal?: boolean;
  mentionedUserIds: string[];
  createdAt: string;
}

/** A past version of a ticket description. Since 1.15. */
export interface WorkspaceExportDescriptionEdit {
  /** Since 1.17; older files carry none and their edits are matched by editor and second. */
  id?: string;
  originId?: string;
  ticketId: string;
  content: string;
  /** Null if the editor no longer exists; such an edit cannot be imported. */
  editedByEmail: string | null;
  createdAt: string;
}

/** A past version of a comment. Since 1.15. */
/** The quoted text and signature an inbound email carried, folded under its comment. Since 1.22. */
export interface WorkspaceExportEmailQuote {
  ticketId: string;
  /** Null when it belongs to the email that opened the ticket (its description). */
  commentId: string | null;
  /** Plain text. */
  content: string;
  method: 'marker' | 'html' | 'text' | 'none';
}

/**
 * Since 1.23: a rewrite or translation the AI made of a ticket's description, as it is now (results of
 * an older text are left out). The import ties it to the description it lands with.
 */
export interface WorkspaceExportAiResult {
  ticketId: string;
  /** Who asked for it; null for a shared result without an owner. A private one whose owner is not there is not imported. */
  userEmail: string | null;
  kind: 'improve' | 'translate';
  /** The language code of a translation; null for an improvement. */
  language: string | null;
  result: string;
  shared: boolean;
  createdAt: string;
}

export interface WorkspaceExportCommentEdit {
  /** Since 1.17; older files carry none and their edits are matched by editor and second. */
  id?: string;
  originId?: string;
  commentId: string;
  content: string;
  /** Null if the editor no longer exists; such an edit cannot be imported. */
  editedByEmail: string | null;
  createdAt: string;
}

export interface WorkspaceExportAttachment {
  id: string;
  /** Identity across workspaces: the id this entity had where it was first created. Since 1.17. */
  originId?: string;
  fileName: string;
  originalName: string;
  mimeType: string;
  size: number;
  /**
   * Archive path of the file's bytes (since 1.16); null when it is not in the file. The import
   * stores the bytes under a new key of its own and skips an attachment without them.
   */
  file?: string | null;
  /** Storage key in the source, written up to 1.15. Never used by the import. */
  s3Key?: string;
  ticketId: string | null;
  commentId: string | null;
  uploadedByEmail: string | null;
  createdAt: string;
}

export interface WorkspaceExportTeamParticipant {
  ticketId: string;
  teamId: string;
  role: string;
}

export interface WorkspaceExportParticipant {
  ticketId: string;
  userEmail: string | null;
  role: string;
}

export interface WorkspaceExportCannedResponse {
  id: string;
  /** Identity across workspaces: the id this entity had where it was first created. Since 1.17. */
  originId?: string;
  title: string;
  content: string;
  createdAt: string;
}

export interface WorkspaceExportCustomField {
  id: string;
  /** Identity across workspaces: the id this entity had where it was first created. Since 1.17. */
  originId?: string;
  name: string;
  type: string;
  options: string[] | null;
  position: number;
  required: boolean;
  createdAt: string;
}

export interface WorkspaceExportCsat {
  /** Source id, so audit entries about the response can follow it. Since 1.14. */
  id?: string;
  ticketId: string;
  /** good, neutral or bad (CsatRating); null while it is not answered. */
  rating: string | null;
  respondedAt: string | null;
  createdAt: string;
}

/** Since 1.15. */
export interface WorkspaceExportKbCategory {
  id: string;
  /** Identity across workspaces: the id this entity had where it was first created. Since 1.17. */
  originId?: string;
  name: string;
  slug: string;
  icon: string | null;
  position: number;
  createdAt: string;
}

/** Since 1.15. */
export interface WorkspaceExportKbArticle {
  id: string;
  /** Identity across workspaces: the id this entity had where it was first created. Since 1.17. */
  originId?: string;
  title: string;
  slug: string;
  /** Stored HTML; sanitized again on import. */
  content: string;
  status: string;
  position: number;
  /** Source KB category id, resolved against `kbCategories`. */
  categoryId: string;
  /** Null if the author no longer exists; such an article cannot be imported. */
  createdByEmail: string | null;
  createdAt: string;
  updatedAt: string | null;
}

export interface WorkspaceExportAuditEntry {
  action: string;
  entityType: string;
  entityId: string;
  /** Null for system and anonymous (portal) events. */
  userEmail: string | null;
  metadata: Record<string, unknown> | null;
  /** Since 1.14; older files fall back to the column defaults ('ticket', 'info', null). */
  category?: string;
  level?: string;
  source?: string | null;
  createdAt: string;
}

/**
 * A mailbox of the workspace (never the platform's system mailbox). Since 1.18. The IMAP password
 * travels only in an export made with credentials; the import always creates mailboxes paused.
 */
export interface WorkspaceExportMailbox {
  /** Source id, so audit entries about the mailbox can follow it. */
  id?: string;
  originId: string;
  address: string;
  type: string;
  imapHost: string | null;
  imapPort: number | null;
  imapUser: string | null;
  /** Only in an export made with credentials. */
  imapPass?: string | null;
  encryption: string;
  imapFolder: string | null;
  pollInterval: number | null;
  addressMode: string;
  acceptedAddresses: string[];
  /** Before 1.41: false meant no confirmation to customers (read as `customerNotices: { muted: ['received'] }`). */
  autoReply?: boolean;
  /** Since 1.41: the template for the tickets it opens; absent, see autoReply. */
  customerNotices?: { muted: string[] | 'all' };
  /** Since 1.41: mail before this moment is never read; null reads everything. */
  readFrom?: string | null;
  postProcessAction: string;
  postProcessFolder: string | null;
  /** How replies to its tickets go out (MailboxSendMode). Since 1.41; absent means as the workspace. */
  sendMode?: string;
  smtpHost?: string | null;
  smtpPort?: number | null;
  smtpUser?: string | null;
  /** Only in an export with credentials. */
  smtpPass?: string | null;
  smtpEncryption?: string | null;
  fromName?: string | null;
  /** Since 1.45: the address it sends as when not its own; null or absent: its own. */
  fromAddress?: string | null;
  /** Since 1.41: it saves a copy of what it sends in its Sent folder; absent means it does not. */
  saveSentCopy?: boolean;
  /** Since 1.41: the folder those copies go to; null or absent detects it. */
  sentFolder?: string | null;
}

/** Since 1.18. Action values name source ids (department, category, tags, user, organization). */
export interface WorkspaceExportEmailRule {
  /** Source id, so audit entries about the rule can follow it. */
  id?: string;
  originId: string;
  name: string;
  position: number;
  isActive: boolean;
  /**
   * Since 1.41: condition sets (any set matches; within a set all lines; within a line any
   * condition; within a condition any value). Older files have the flat list, all required.
   */
  conditions: { allOf: { anyOf: { field: string; operator: string; values: string[] }[] }[] }[] | { field: string; operator: string; value: string }[];
  /** Since 1.41: when the rule matches, the rules below it do not run. Older files: true. */
  stopProcessing?: boolean;
  actions: { type: string; value?: string; countInMetrics?: boolean; notifyTeam?: boolean }[];
  /** Origin ids of the mailboxes the rule is limited to; empty means every mailbox. */
  mailboxOriginIds: string[];
}

/** The workspace's own SMTP sender. Since 1.18. */
export interface WorkspaceExportEmailSender {
  smtpHost: string;
  smtpPort: number;
  smtpUser: string;
  /** Only in an export made with credentials. */
  smtpPass?: string;
  smtpFrom: string;
  encryption: string;
  fromName: string | null;
  fromEmail: string | null;
  /**
   * Since 1.41: the sender sends as this mailbox (its origin id), with that mailbox's server. The
   * fields above are then a copy of that server, for an import that cannot link it.
   */
  mailboxOriginId?: string | null;
}

/** Since 1.18. The import always creates webhooks inactive. */
export interface WorkspaceExportWebhook {
  /** Source id, so audit entries about the webhook can follow it. */
  id?: string;
  originId: string;
  url: string;
  events: string[];
  /** Only in an export made with credentials. */
  secret?: string;
}

/** The workspace's own web analytics and whether it shares usage with the installation. Since 1.19. */
export interface WorkspaceExportAnalytics {
  /** 'matomo', or null when the workspace has no analytics of its own. */
  provider: string | null;
  serverUrl: string | null;
  siteId: string | null;
  useCookies: boolean;
  trackEvents: boolean;
  shareWithInstallation: boolean;
}

/**
 * How the workspace shows its ticket references, with the key of the random ones, so a workspace
 * moved to another installation keeps showing the same references. Since 1.20.
 */
export interface WorkspaceExportTicketReference {
  style: string;
  prefix: string;
  secret: string | null;
  /** Whether new tickets carry their organization's reference; absent means no. Since 1.41. */
  includeOrganization?: boolean;
}

/** One language of one customer email, as the workspace or one of its addresses wrote it. Since 1.41. */
export interface WorkspaceExportEmailTemplate {
  kind: string;
  lang: string;
  /** Origin id of the address whose own text it is; null for the workspace's. */
  mailboxOriginId: string | null;
  subject: string | null;
  headline: string | null;
  body: string | null;
  before: string | null;
  after: string | null;
}

/** The wording of the workspace's customer emails and their footer. Since 1.41. */
export interface WorkspaceExportEmailTemplates {
  templates: WorkspaceExportEmailTemplate[];
  footer: { phone: string | null; website: string | null; hours: Record<string, string> };
  /** Origin ids of the addresses that use their own texts. */
  mailboxOriginIdsWithOwnTemplates: string[];
}

export interface WorkspaceExportData {
  version: string;
  exportedAt: string;
  workspace: {
    name: string;
    description: string;
    slaPolicy: Record<string, unknown> | null;
    metadata: Record<string, unknown> | null;
    /** Branding text. Since 1.15. */
    appName?: string | null;
    appSubtitle?: string | null;
    /** Branding images, null when the workspace has none. Since 1.16. */
    logoFile?: WorkspaceExportFile | null;
    iconFile?: WorkspaceExportFile | null;
  };
  users: WorkspaceExportUser[];
  organizations: WorkspaceExportOrganization[];
  departments: WorkspaceExportDepartment[];
  /** Since 1.45; absent in older files, read as none. */
  teams: WorkspaceExportTeam[];
  tags: WorkspaceExportTag[];
  categories: WorkspaceExportCategory[];
  projects: WorkspaceExportProject[];
  tickets: WorkspaceExportTicket[];
  comments: WorkspaceExportComment[];
  descriptionEdits: WorkspaceExportDescriptionEdit[];
  commentEdits: WorkspaceExportCommentEdit[];
  attachments: WorkspaceExportAttachment[];
  participants: WorkspaceExportParticipant[];
  /** Teams following or collaborating on a ticket; empty in files from before 1.45. */
  teamParticipants: WorkspaceExportTeamParticipant[];
  /** Since 1.22; older files carry none. */
  emailQuotes: WorkspaceExportEmailQuote[];
  /** Since 1.23; older files carry none. */
  aiResults: WorkspaceExportAiResult[];
  cannedResponses: WorkspaceExportCannedResponse[];
  customFields: WorkspaceExportCustomField[];
  csatResponses: WorkspaceExportCsat[];
  kbCategories: WorkspaceExportKbCategory[];
  kbArticles: WorkspaceExportKbArticle[];
  auditLog: WorkspaceExportAuditEntry[];
  /** Since 1.18. API keys are never exported. */
  mailboxes: WorkspaceExportMailbox[];
  emailRules: WorkspaceExportEmailRule[];
  emailSender: WorkspaceExportEmailSender | null;
  webhooks: WorkspaceExportWebhook[];
  customDomain: string | null;
  /** Null when the workspace never configured analytics (defaults apply). Since 1.19. */
  analytics: WorkspaceExportAnalytics | null;
  /** Null when the file predates 1.20 (the default format applies). */
  ticketReference: WorkspaceExportTicketReference | null;
  /** Since 1.41; absent in older files, whose tickets take the behaviour's default status. */
  ticketStatuses?: WorkspaceExportTicketStatus[];
  /** Since 1.41; absent or null when the workspace wrote none of its emails and has no footer. */
  emailTemplates?: WorkspaceExportEmailTemplates | null;
  /** True when the export carries passwords and secrets (mailboxes, email sender, webhooks). Since 1.18. */
  credentialsIncluded: boolean;
  /** Files the source storage no longer had when this export was made. Since 1.16. */
  missingFiles?: WorkspaceExportMissingFile[];
}
