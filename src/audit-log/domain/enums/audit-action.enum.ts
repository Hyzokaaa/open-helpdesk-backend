export enum AuditAction {
  // Ticket
  TICKET_CREATED = 'ticket-created',
  TICKET_UPDATED = 'ticket-updated',
  TICKET_STATUS_CHANGED = 'ticket-status-changed',
  /** A resolved or discarded ticket taken back to work, with its reason. */
  TICKET_REOPENED = 'ticket-reopened',
  TICKET_ASSIGNED = 'ticket-assigned',
  TICKET_PICKED_UP = 'ticket-picked-up',
  /** Never emitted: transfers are recorded as transfer-request-* entries. */
  TICKET_TRANSFERRED = 'ticket-transferred',
  TICKET_DELETED = 'ticket-deleted',
  /** A system admin brought a deleted ticket back. */
  TICKET_RESTORED = 'ticket-restored',
  /** An agent changed which emails the customer side of a ticket gets, with before and after. */
  TICKET_CUSTOMER_NOTICES_CHANGED = 'ticket-customer-notices-changed',
  /**
   * What the team hears of a ticket changed: an agent set it by hand, or the ticket stopped being
   * kept quiet because somebody on the team worked on it. With before and after.
   */
  TICKET_TEAM_NOTICES_CHANGED = 'ticket-team-notices-changed',

  // Transfer requests
  TRANSFER_REQUEST_CREATED = 'transfer-request-created',
  TRANSFER_REQUEST_ACCEPTED = 'transfer-request-accepted',
  TRANSFER_REQUEST_REJECTED = 'transfer-request-rejected',
  TRANSFER_REQUEST_CANCELLED = 'transfer-request-cancelled',
  TRANSFER_REQUEST_EXPIRED = 'transfer-request-expired',

  // Comment
  COMMENT_CREATED = 'comment-created',
  COMMENT_EDITED = 'comment-edited',

  // Workspace
  WORKSPACE_CREATED = 'workspace-created',
  WORKSPACE_UPDATED = 'workspace-updated',
  /** Deleted and recoverable until its purge date (older entries: erased at once). */
  WORKSPACE_DELETED = 'workspace-deleted',
  WORKSPACE_RESTORED = 'workspace-restored',
  /** Turned off by a system administrator (abuse, non-payment, a pause), with its reason. */
  WORKSPACE_SUSPENDED = 'workspace-suspended',
  WORKSPACE_REACTIVATED = 'workspace-reactivated',
  /** Erased for good with all its data and files, by the scheduler or a system admin. */
  WORKSPACE_PURGED = 'workspace-purged',
  WORKSPACE_PALETTE_UPDATED = 'workspace-palette-updated',
  WORKSPACE_DEFAULT_LANGUAGE_UPDATED = 'workspace-default-language-updated',
  WORKSPACE_DEFAULT_LANGUAGE_APPLIED = 'workspace-default-language-applied',
  WORKSPACE_SLA_UPDATED = 'workspace-sla-updated',
  /** No longer emitted: older entries were written after an import finished. See WORKSPACE_IMPORT_COMPLETED. */
  WORKSPACE_IMPORT_STARTED = 'workspace-import-started',
  WORKSPACE_IMPORT_COMPLETED = 'workspace-import-completed',
  WORKSPACE_IMPORT_FAILED = 'workspace-import-failed',
  WORKSPACE_MEMBERS_IMPORTED = 'workspace-members-imported',
  WORKSPACE_EXPORTED = 'workspace-exported',
  /** An export link was created; the file itself is built when the link is downloaded. */
  WORKSPACE_EXPORT_CREATED = 'workspace-export-created',
  WORKSPACE_EXPORT_LINK_DOWNLOADED = 'workspace-export-link-downloaded',
  WORKSPACE_SYSTEM_MAILBOX_TOGGLED = 'workspace-system-mailbox-toggled',
  /** The portal or the public knowledge base was opened or closed. */
  WORKSPACE_PORTAL_ACCESS_UPDATED = 'workspace-portal-access-updated',
  WORKSPACE_CUSTOM_DOMAIN_SET = 'workspace-custom-domain-set',
  WORKSPACE_CUSTOM_DOMAIN_VERIFIED = 'workspace-custom-domain-verified',
  /** A DNS check that did not pass; says which record was missing. */
  WORKSPACE_CUSTOM_DOMAIN_VERIFICATION_FAILED = 'workspace-custom-domain-verification-failed',
  WORKSPACE_CUSTOM_DOMAIN_REMOVED = 'workspace-custom-domain-removed',
  /** Another workspace proved the domain while this one no longer did (in the bin, or not pointing here): it lost it. */
  WORKSPACE_CUSTOM_DOMAIN_RELEASED = 'workspace-custom-domain-released',
  /** The daily check found the verified domain no longer pointing to the installation. */
  WORKSPACE_CUSTOM_DOMAIN_CHECK_FAILED = 'workspace-custom-domain-check-failed',
  /** It kept failing: sessions are no longer handed over to it until it points here again. */
  WORKSPACE_CUSTOM_DOMAIN_DISTRUSTED = 'workspace-custom-domain-distrusted',
  /** It points to the installation again after failing. */
  WORKSPACE_CUSTOM_DOMAIN_RECOVERED = 'workspace-custom-domain-recovered',
  WORKSPACE_BRANDING_UPDATED = 'workspace-branding-updated',
  WORKSPACE_TICKET_OPEN_MODE_UPDATED = 'workspace-ticket-open-mode-updated',
  WORKSPACE_REOPEN_WINDOW_UPDATED = 'workspace-reopen-window-updated',
  WORKSPACE_MEMBER_SUSPENDED = 'workspace-member-suspended',
  WORKSPACE_MEMBER_UNSUSPENDED = 'workspace-member-unsuspended',
  /** The kinds of customer email the workspace stops for a contact changed. */
  WORKSPACE_MEMBER_CUSTOMER_EMAILS_CHANGED = 'workspace-member-customer-emails-changed',
  /** The team's notes about a member changed (the text is not logged). */
  WORKSPACE_MEMBER_NOTES_CHANGED = 'workspace-member-notes-changed',
  WORKSPACE_LOGO_UPDATED = 'workspace-logo-updated',
  WORKSPACE_LOGO_REMOVED = 'workspace-logo-removed',
  WORKSPACE_ANALYTICS_UPDATED = 'workspace-analytics-updated',
  /** The ticket reference format (sequential or random) or its prefix changed. */
  WORKSPACE_TICKET_REFERENCE_UPDATED = 'workspace-ticket-reference-updated',
  /** Every existing ticket was given a reference in the current format; the old ones stop working. */
  WORKSPACE_TICKET_REFERENCES_CONVERTED = 'workspace-ticket-references-converted',
  SYSTEM_BRANDING_UPDATED = 'system-branding-updated',
  SYSTEM_LANGUAGE_UPDATED = 'system-language-updated',
  SYSTEM_INTERFACE_UPDATED = 'system-interface-updated',
  /** Whether every email checks first that its recipients' domains can receive email. */
  SYSTEM_EMAIL_DELIVERY_UPDATED = 'system-email-delivery-updated',
  /** How the installation handles misuse: suspensions, alerts on suspicious activity. */
  SYSTEM_SAFETY_UPDATED = 'system-safety-updated',
  /** The installation's logo or icon; an SVG is accepted, so a change is worth knowing about. */
  SYSTEM_LOGO_UPDATED = 'system-logo-updated',
  SYSTEM_LOGO_REMOVED = 'system-logo-removed',

  // Members
  MEMBER_ADDED = 'member-added',
  MEMBER_REMOVED = 'member-removed',
  MEMBER_ROLE_CHANGED = 'member-role-changed',

  // Invitations
  INVITATION_CREATED = 'invitation-created',
  INVITATION_BATCH_CREATED = 'invitation-batch-created',
  INVITATION_RESENT = 'invitation-resent',
  INVITATION_CANCELLED = 'invitation-cancelled',
  INVITATION_ACCEPTED = 'invitation-accepted',
  INVITATION_REJECTED = 'invitation-rejected',
  /** Noticed by the hourly check once its link stopped working; recorded with no actor */
  INVITATION_EXPIRED = 'invitation-expired',

  // User
  USER_CREATED = 'user-created',
  USER_ACTIVATED = 'user-activated',
  USER_DEACTIVATED = 'user-deactivated',
  /** Suspended with a reason, together with the workspaces the person owns. */
  USER_SUSPENDED = 'user-suspended',
  USER_REACTIVATED = 'user-reactivated',
  /** The installation stopped (or resumed) emailing a person. */
  USER_EMAILS_CHANGED = 'user-emails-changed',
  USER_ADMIN_TOGGLED = 'user-admin-toggled',
  USER_SIGNED_UP = 'user-signed-up',
  USER_NAME_UPDATED = 'user-name-updated',
  USER_LANGUAGE_CHANGED = 'user-language-changed',
  USER_THEME_CHANGED = 'user-theme-changed',
  USER_TICKET_OPEN_MODE_CHANGED = 'user-ticket-open-mode-changed',
  /** A workspace admin or a system admin changed someone else's preferences. */
  USER_PREFERENCES_CHANGED_BY_ADMIN = 'user-preferences-changed-by-admin',
  USER_EMAIL_VERIFIED_BY_ADMIN = 'user-email-verified-by-admin',
  /** An admin sent someone the link to set a new password (the admin never sees or sets it). */
  USER_PASSWORD_RESET_SENT_BY_ADMIN = 'user-password-reset-sent-by-admin',
  /** An admin signed someone out everywhere. */
  USER_SESSIONS_REVOKED_BY_ADMIN = 'user-sessions-revoked-by-admin',
  USER_DATE_FORMAT_CHANGED = 'user-date-format-changed',
  USER_TIMEZONE_CHANGED = 'user-timezone-changed',
  USER_PASSWORD_CHANGED = 'user-password-changed',
  /** The current password given was wrong. */
  USER_PASSWORD_CHANGE_FAILED = 'user-password-change-failed',
  /** A system admin changed someone's email address. */
  USER_EMAIL_CHANGED = 'user-email-changed',

  // Auth
  USER_LOGGED_IN = 'user-logged-in',
  /** Any failed sign-in, for an existing account or not; the reason is kept only here. */
  USER_LOGIN_FAILED = 'user-login-failed',
  USER_FORGOT_PASSWORD = 'user-forgot-password',
  USER_RESET_PASSWORD = 'user-reset-password',
  USER_PASSWORD_RESET_FAILED = 'user-password-reset-failed',
  USER_EMAIL_VERIFIED = 'user-email-verified',
  USER_OAUTH_LOGIN = 'user-oauth-login',
  USER_OAUTH_LOGIN_FAILED = 'user-oauth-login-failed',
  /** An API key exchanged an email for a session (POST /api/v1/auth/exchange). */
  API_SESSION_EXCHANGED = 'api-session-exchanged',
  /** A signed-in browser carried its session to another address of the installation (#37). */
  SESSION_HANDED_OVER = 'session-handed-over',
  /** A request refused for lack of permission, recorded by the exception filter. */
  PERMISSION_DENIED = 'permission-denied',
  USER_RESEND_VERIFICATION = 'user-resend-verification',

  // Mailbox
  MAILBOX_CREATED = 'mailbox-created',
  /** A refused attempt, so a mailbox that "fails to add" leaves a reason behind */
  MAILBOX_CREATE_FAILED = 'mailbox-create-failed',
  MAILBOX_UPDATED = 'mailbox-updated',
  MAILBOX_DELETED = 'mailbox-deleted',
  /** A customer email's wording was saved (the audit keeps the text before and after). */
  EMAIL_TEMPLATE_UPDATED = 'email-template-updated',
  /** A customer email went back to the app's text (the old text is kept here). */
  EMAIL_TEMPLATE_RESET = 'email-template-reset',
  EMAIL_TEMPLATE_TEST_SENT = 'email-template-test-sent',
  EMAIL_FOOTER_UPDATED = 'email-footer-updated',
  /** An address started or stopped using its own texts. */
  MAILBOX_OWN_TEMPLATES_CHANGED = 'mailbox-own-templates-changed',
  MAILBOX_PAUSED = 'mailbox-paused',
  MAILBOX_RESUMED = 'mailbox-resumed',
  MAILBOX_POLL_TRIGGERED = 'mailbox-poll-triggered',
  /** No longer emitted: older entries were written after the import finished. See MAILBOX_IMPORTED. */
  MAILBOX_IMPORT_STARTED = 'mailbox-import-started',
  /** A manual import of past mail finished, with how many messages it handled. */
  MAILBOX_IMPORTED = 'mailbox-imported',
  MAILBOX_TEST_CONNECTION = 'mailbox-test-connection',

  // Email system
  /** No longer emitted: two entries per poll buried everything else. */
  IMAP_POLL_STARTED = 'imap-poll-started',
  /** Only for a poll that brought mail, or the first one to succeed after failures. */
  IMAP_POLL_COMPLETED = 'imap-poll-completed',
  /** Only when a mailbox starts failing or its error changes, not on every retry. */
  IMAP_POLL_FAILED = 'imap-poll-failed',
  /** A fetched message that could not be routed; it is not retried. */
  EMAIL_PROCESSING_FAILED = 'email-processing-failed',
  EMAIL_RECEIVED = 'email-received',
  EMAIL_SENT = 'email-sent',
  EMAIL_SEND_FAILED = 'email-send-failed',
  /** The email was sent, but its copy could not be saved in the mailbox's Sent folder. */
  EMAIL_SENT_COPY_FAILED = 'email-sent-copy-failed',
  /** Never emitted: each message is recorded as email-received on its mailbox. */
  INBOUND_EMAIL_PROCESSED = 'inbound-email-processed',

  // Email sender config
  EMAIL_SENDER_CONFIGURED = 'email-sender-configured',
  EMAIL_SENDER_DELETED = 'email-sender-deleted',
  EMAIL_SENDER_TEST_CONNECTION = 'email-sender-test-connection',

  // Custom fields
  CUSTOM_FIELD_CREATED = 'custom-field-created',
  CUSTOM_FIELD_UPDATED = 'custom-field-updated',
  CUSTOM_FIELD_DELETED = 'custom-field-deleted',
  CUSTOM_FIELD_REORDERED = 'custom-field-reordered',

  // Tags
  TAG_CREATED = 'tag-created',
  TAG_DELETED = 'tag-deleted',

  // Departments
  DEPARTMENT_CREATED = 'department-created',
  DEPARTMENT_UPDATED = 'department-updated',
  DEPARTMENT_DELETED = 'department-deleted',
  DEPARTMENT_RESTORED = 'department-restored',
  DEPARTMENT_MEMBER_ADDED = 'department-member-added',
  DEPARTMENT_MEMBER_REMOVED = 'department-member-removed',
  DEPARTMENT_TEAM_ADDED = 'department-team-added',
  DEPARTMENT_TEAM_REMOVED = 'department-team-removed',
  TEAM_CREATED = 'team-created',
  TEAM_UPDATED = 'team-updated',
  TEAM_DELETED = 'team-deleted',
  TEAM_RESTORED = 'team-restored',
  TEAM_MEMBER_ADDED = 'team-member-added',
  TEAM_MEMBER_REMOVED = 'team-member-removed',

  // Organizations
  ORGANIZATION_CREATED = 'organization-created',
  ORGANIZATION_UPDATED = 'organization-updated',
  ORGANIZATION_DELETED = 'organization-deleted',
  ORGANIZATION_RESTORED = 'organization-restored',
  ORGANIZATION_MEMBER_ADDED = 'organization-member-added',
  ORGANIZATION_MEMBER_REMOVED = 'organization-member-removed',
  /** A member moved to another organization (or out of one) from the member list. */
  MEMBER_ORGANIZATION_CHANGED = 'member-organization-changed',
  /** A workspace stopped (or resumed) emailing a contact. */
  MEMBER_EMAILS_CHANGED = 'member-emails-changed',
  ORGANIZATION_LOGO_UPDATED = 'organization-logo-updated',
  ORGANIZATION_LOGO_REMOVED = 'organization-logo-removed',
  ORGANIZATION_ICON_UPDATED = 'organization-icon-updated',
  ORGANIZATION_ICON_REMOVED = 'organization-icon-removed',

  // Projects
  PROJECT_CREATED = 'project-created',
  PROJECT_UPDATED = 'project-updated',
  PROJECT_DELETED = 'project-deleted',
  PROJECT_RESTORED = 'project-restored',
  PROJECT_CATEGORY_LINKED = 'project-category-linked',
  PROJECT_CATEGORY_UNLINKED = 'project-category-unlinked',

  // Ticket Categories
  TICKET_CATEGORY_CREATED = 'ticket-category-created',
  TICKET_CATEGORY_UPDATED = 'ticket-category-updated',
  TICKET_CATEGORY_DELETED = 'ticket-category-deleted',

  // Ticket statuses (the workspace's own; a ticket changing status is TICKET_STATUS_CHANGED)
  TICKET_STATUS_CREATED = 'ticket-status-created',
  TICKET_STATUS_UPDATED = 'ticket-status-updated',
  TICKET_STATUSES_REORDERED = 'ticket-statuses-reordered',
  TICKET_STATUS_DEACTIVATED = 'ticket-status-deactivated',
  TICKET_STATUS_ACTIVATED = 'ticket-status-activated',
  TICKET_STATUS_DELETED = 'ticket-status-deleted',

  // Email rules
  EMAIL_RULE_CREATED = 'email-rule-created',
  EMAIL_RULE_UPDATED = 'email-rule-updated',
  EMAIL_RULE_DELETED = 'email-rule-deleted',
  EMAIL_RULE_REORDERED = 'email-rule-reordered',

  // Canned responses
  CANNED_RESPONSE_CREATED = 'canned-response-created',
  CANNED_RESPONSE_UPDATED = 'canned-response-updated',
  CANNED_RESPONSE_DELETED = 'canned-response-deleted',

  // Webhooks
  WEBHOOK_CREATED = 'webhook-created',
  WEBHOOK_UPDATED = 'webhook-updated',
  WEBHOOK_DELETED = 'webhook-deleted',

  // Matrix notices
  MATRIX_BOT_CONNECTED = 'matrix-bot-connected',
  MATRIX_BOT_DISCONNECTED = 'matrix-bot-disconnected',
  MATRIX_ROOM_CONFIGURED = 'matrix-room-configured',
  MATRIX_ROOM_REMOVED = 'matrix-room-removed',
  MATRIX_ROOM_PAUSED = 'matrix-room-paused',
  MATRIX_TEST_NOTICE = 'matrix-test-notice',
  /** A user verified their own Matrix account for personal notices. */
  MATRIX_ACCOUNT_CONNECTED = 'matrix-account-connected',
  MATRIX_ACCOUNT_DISCONNECTED = 'matrix-account-disconnected',
  /** The user left or blocked a bot's direct chat: their Matrix notices stopped. */
  MATRIX_ACCOUNT_LOST = 'matrix-account-lost',
  /** A personal Matrix notice went out to someone's chat. */
  MATRIX_NOTICE_SENT = 'matrix-notice-sent',
  /** One that did not, with why: no bot, the chat paused by its user, too many in a minute, or Matrix failing. */
  MATRIX_NOTICE_NOT_SENT = 'matrix-notice-not-sent',

  // API keys
  API_KEY_CREATED = 'api-key-created',
  API_KEY_DELETED = 'api-key-deleted',

  // Knowledge base
  KB_CATEGORY_CREATED = 'kb-category-created',
  KB_CATEGORY_UPDATED = 'kb-category-updated',
  KB_CATEGORY_DELETED = 'kb-category-deleted',
  KB_CATEGORY_REORDERED = 'kb-category-reordered',
  KB_ARTICLE_CREATED = 'kb-article-created',
  KB_ARTICLE_UPDATED = 'kb-article-updated',
  KB_ARTICLE_DELETED = 'kb-article-deleted',
  KB_ARTICLE_REORDERED = 'kb-article-reordered',

  // System config
  SYSTEM_EMAIL_SETTINGS_CONFIGURED = 'system-email-settings-configured',
  SYSTEM_EMAIL_SETTINGS_DELETED = 'system-email-settings-deleted',
  SYSTEM_EMAIL_TEST_CONNECTION = 'system-email-test-connection',
  /** The installation's AI provider, model or key was set or changed (never the key itself). */
  // Updates of the installation: as the update scripts tell them, and each new version the backend starts on
  SYSTEM_UPDATE_STARTED = 'system-update-started',
  SYSTEM_UPDATE_FINISHED = 'system-update-finished',
  SYSTEM_UPDATE_FAILED = 'system-update-failed',
  SYSTEM_VERSION_CHANGED = 'system-version-changed',
  SYSTEM_AI_SETTINGS_CONFIGURED = 'system-ai-settings-configured',
  SYSTEM_AI_SETTINGS_DELETED = 'system-ai-settings-deleted',
  SYSTEM_AI_TEST_CONNECTION = 'system-ai-test-connection',
  /** A model's price per million tokens, set by hand (it wins over the published one). */
  SYSTEM_AI_PRICE_SET = 'system-ai-price-set',
  SYSTEM_AI_PRICE_REMOVED = 'system-ai-price-removed',
  /** The daily refresh of published AI prices was turned on or off. */
  SYSTEM_AI_PRICES_AUTO_REFRESH_SET = 'system-ai-prices-auto-refresh-set',
  /** Published AI prices downloaded by hand, or a daily download that failed. */
  SYSTEM_AI_PRICES_REFRESHED = 'system-ai-prices-refreshed',
  SYSTEM_MAILBOX_CONFIGURED = 'system-mailbox-configured',
  SYSTEM_MAILBOX_DELETED = 'system-mailbox-deleted',
  SYSTEM_MAILBOX_TEST_CONNECTION = 'system-mailbox-test-connection',
  SYSTEM_ANALYTICS_UPDATED = 'system-analytics-updated',
  /** Retention turned on or off, or its days changed. */
  AUDIT_RETENTION_UPDATED = 'audit-retention-updated',
  WORKSPACE_AUDIT_RETENTION_UPDATED = 'workspace-audit-retention-updated',
  /** The daily retention run deleted entries, with how many per category. */
  AUDIT_LOG_PRUNED = 'audit-log-pruned',
  /** How long deleted tickets, projects, departments and organizations are kept. */
  DELETED_ITEMS_RETENTION_UPDATED = 'deleted-items-retention-updated',
  /** The daily run erased deleted items past their retention, with how many of each kind. */
  DELETED_ITEMS_PURGED = 'deleted-items-purged',
  /** A workspace went past the abuse limits in the last hour and the installation's admins were told. */
  ABUSE_ALERT_RAISED = 'abuse-alert-raised',
  /** A system admin sent an arbitrary email through the installation's own sender. */
  SYSTEM_ADMIN_EMAIL_SENT = 'system-admin-email-sent',
  SYSTEM_NOTIFICATION_SETTINGS_UPDATED = 'system-notification-settings-updated',
  WORKSPACE_CREATION_POLICY_UPDATED = 'workspace-creation-policy-updated',

  // Notifications
  NOTIFICATION_PREFERENCES_UPDATED = 'notification-preferences-updated',
  /** A workspace admin or a system admin changed someone else's notification choices. */
  NOTIFICATION_PREFERENCES_CHANGED_BY_ADMIN = 'notification-preferences-changed-by-admin',

  // CSAT
  CSAT_RATING_SUBMITTED = 'csat-rating-submitted',

  // SLA
  SLA_FIRST_RESPONSE_BREACHED = 'sla-first-response-breached',
  SLA_RESOLUTION_BREACHED = 'sla-resolution-breached',

  // Portal
  PORTAL_TICKET_CREATED = 'portal-ticket-created',
  PORTAL_COMMENT_CREATED = 'portal-comment-created',

  // AI on a ticket: a rewrite or translation asked for (or handed out again), shown to the agents or not, removed
  AI_TEXT_IMPROVED = 'ai-text-improved',
  AI_TEXT_TRANSLATED = 'ai-text-translated',
  AI_RESULT_SHARED = 'ai-result-shared',
  AI_RESULT_UNSHARED = 'ai-result-unshared',
  AI_RESULT_REMOVED = 'ai-result-removed',

  // Attachments
  ATTACHMENT_UPLOADED = 'attachment-uploaded',
  ATTACHMENT_DELETED = 'attachment-deleted',

  // Participants
  PARTICIPANT_ADDED = 'participant-added',
  PARTICIPANT_REMOVED = 'participant-removed',
}
