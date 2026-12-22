import { aiSourceHash } from '../../../ticket/domain/ticket-ai-source';
import { DataSource } from 'typeorm';
import { ulid } from 'ulid';
import { WorkspaceExportEmailTemplates, WorkspaceExportData, WorkspaceExportEmailSender, WorkspaceExportFile, WorkspaceExportMissingFile } from '../workspace-export';
import { CURRENT_VERSION } from './workspace-export-transforms';
import { formatTicketReference, ticketReferenceFormatOf } from '../../../ticket/domain/ticket-reference';
import { WorkspaceTicketReference } from '../entities/workspace-ticket-reference';
import { ExtractMentions } from '../../../comment/domain/services/comment-extract-mentions';
import { StorageService } from '../../../shared/domain/storage-service';
import { SecretCipher } from '../../../shared/domain/secret-cipher';
import { readStoredSecret } from '../../../shared/domain/stored-secret';
import { IMPORT_LINK_TYPES as LINK, ImportLinkType } from '../workspace-import-link';
import { cleanCustomerNotices } from '../../../ticket/domain/customer-notices';
import { cleanTeamNotices } from '../../../ticket/domain/team-notices';

const extractMentions = new ExtractMentions();

/** A simple-array column (comments.mentionedUserIds, webhooks.events), which raw SQL returns as comma-joined text. */
function simpleArrayOf(value: unknown): string[] {
  if (Array.isArray(value)) return value;
  return typeof value === 'string' && value ? value.split(',') : [];
}

/** A stored file the export carries, under the archive path the JSON refers to it by. */
export interface WorkspaceExportFileSource {
  path: string;
  storageKey: string;
  size: number;
}

export interface WorkspaceExportBundle {
  data: WorkspaceExportData;
  /** In archive order. Only files storage has; the missing ones are listed in data.missingFiles. */
  files: WorkspaceExportFileSource[];
}

/** Something in the JSON that refers to a stored file, filled in once storage has been asked. */
interface FileReference {
  storageKey: string;
  missing: WorkspaceExportMissingFile;
  /** Sets the archive path (null when missing) and the size of the bytes carried. */
  apply(file: string | null, size: number | null): void;
}

const MIME_BY_EXTENSION: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  svg: 'image/svg+xml',
};

const STAT_CONCURRENCY = 8;

export interface ExportOptions {
  /**
   * Carry the passwords and secrets of the workspace configuration (mailbox IMAP passwords, the
   * email sender's SMTP password, webhook secrets). Off by default: without it they are absent.
   */
  includeCredentials?: boolean;
}

export class ExportWorkspace {
  /** Without storage, files are listed as carried without checking them (no bytes can follow). */
  constructor(
    private readonly dataSource: DataSource,
    /** Reads the passwords and secrets the database keeps encrypted: a file with credentials carries them readable. */
    private readonly secrets: SecretCipher,
    private readonly storage?: StorageService,
  ) {}

  /** A saved password as the file carries it; one that cannot be read any more is left out. */
  /**
   * The wording of the workspace's customer emails and their footer, null when it wrote none and has
   * no footer. An address's texts name it by its origin, as the email rules do.
   */
  private exportedEmailTemplates(rows: any[], settings: any | null, mailboxOrigin: (id: string) => string): WorkspaceExportEmailTemplates | null {
    const hours = settings?.hours && typeof settings.hours === 'object' ? settings.hours : {};
    const footer = { phone: settings?.phone ?? null, website: settings?.website ?? null, hours };
    const own: string[] = Array.isArray(settings?.mailboxesWithOwnTemplates) ? settings.mailboxesWithOwnTemplates : [];
    if (rows.length === 0 && !footer.phone && !footer.website && Object.keys(hours).length === 0 && own.length === 0) return null;
    return {
      templates: rows.map((r) => ({
        kind: r.kind,
        lang: r.lang,
        mailboxOriginId: r.mailboxId ? mailboxOrigin(r.mailboxId) : null,
        subject: r.subject ?? null,
        headline: r.headline ?? null,
        body: r.body ?? null,
        before: r.before ?? null,
        after: r.after ?? null,
      })),
      footer,
      mailboxOriginIdsWithOwnTemplates: own.map(mailboxOrigin),
    };
  }

  private plain(stored: string | null | undefined): string | null {
    return readStoredSecret(this.secrets, stored ?? null).value;
  }

  /**
   * The workspace sender as the file carries it. Linked to one of its mailboxes, it says which
   * (by origin id, remapped on import) and carries a copy of that mailbox's server as its own, as
   * the sender would send with it now: an import that cannot link it uses the copy. A sender with
   * no server to carry (linked from the start to a mailbox that is not exported) is left out.
   */
  private exportedSender(
    sender: any,
    mailboxes: any[],
    includeCredentials: boolean,
    mailboxOriginOf: (id: string) => string,
  ): WorkspaceExportEmailSender | null {
    const linked = sender.mailboxId ? mailboxes.find((m) => m.id === sender.mailboxId) : null;
    if (linked && linked.type === 'imap' && linked.sendMode === 'own-smtp' && linked.smtpHost && linked.smtpPort) {
      // As Mailbox.smtpConfig: user and password left empty take the receiving account's, the
      // password only on the same server
      const sameServer = !!linked.imapHost && String(linked.smtpHost).trim().toLowerCase() === String(linked.imapHost).trim().toLowerCase();
      const smtpPass = this.plain(linked.smtpPass) || (sameServer ? this.plain(linked.imapPass) : null) || '';
      return {
        smtpHost: linked.smtpHost,
        smtpPort: linked.smtpPort,
        smtpUser: linked.smtpUser || linked.imapUser || linked.address,
        ...(includeCredentials ? { smtpPass } : {}),
        smtpFrom: linked.address,
        encryption: linked.smtpEncryption ?? 'tls',
        fromName: linked.fromName ?? null,
        fromEmail: linked.address,
        mailboxOriginId: mailboxOriginOf(linked.id),
      };
    }
    if (!sender.smtpHost?.trim()) return null;
    return {
      smtpHost: sender.smtpHost,
      smtpPort: sender.smtpPort,
      smtpUser: sender.smtpUser,
      ...(includeCredentials ? { smtpPass: this.plain(sender.smtpPass) ?? '' } : {}),
      smtpFrom: sender.smtpFrom,
      encryption: sender.encryption,
      fromName: sender.fromName ?? null,
      fromEmail: sender.fromEmail ?? null,
    };
  }

  async execute(workspaceId: string, options: ExportOptions = {}): Promise<WorkspaceExportData> {
    return (await this.prepare(workspaceId, options)).data;
  }

  /**
   * The export JSON plus the stored files it refers to. Storage keys never reach the JSON: each
   * file gets an archive path. A file storage no longer has stays as metadata with `file: null`
   * and is listed in `missingFiles`, so one lost object never fails the whole export.
   */
  async prepare(workspaceId: string, options: ExportOptions = {}): Promise<WorkspaceExportBundle> {
    const references: FileReference[] = [];
    const data = await this.collect(workspaceId, references, options.includeCredentials === true);

    const sizes: (number | null | undefined)[] = new Array(references.length).fill(undefined);
    if (this.storage) {
      const storage = this.storage;
      let next = 0;
      const worker = async () => {
        while (next < references.length) {
          const index = next++;
          sizes[index] = (await storage.stat(references[index].storageKey))?.size ?? null;
        }
      };
      await Promise.all(Array.from({ length: Math.min(STAT_CONCURRENCY, references.length) }, worker));
    }

    const files: WorkspaceExportFileSource[] = [];
    const missingFiles: WorkspaceExportMissingFile[] = [];
    references.forEach((reference, index) => {
      const size = sizes[index];
      if (size === null) {
        reference.apply(null, null);
        missingFiles.push(reference.missing);
        return;
      }
      const path = `files/${ulid()}`;
      reference.apply(path, size ?? null);
      files.push({ path, storageKey: reference.storageKey, size: size ?? 0 });
    });
    data.missingFiles = missingFiles;
    return { data, files };
  }

  private async collect(workspaceId: string, references: FileReference[], includeCredentials: boolean): Promise<WorkspaceExportData> {
    /** A logo or icon: stored under a key ending in its image extension, its type kept nowhere else. */
    const imageFile = (key: string, missing: Omit<WorkspaceExportMissingFile, 'fileName'>): WorkspaceExportFile => {
      const fileName = key.split('/').pop() || 'image';
      const extension = fileName.includes('.') ? fileName.split('.').pop()!.toLowerCase() : '';
      const ref: WorkspaceExportFile = {
        file: null,
        fileName,
        mimeType: MIME_BY_EXTENSION[extension] ?? 'application/octet-stream',
        size: null,
      };
      references.push({
        storageKey: key,
        missing: { ...missing, fileName },
        apply: (file, size) => { ref.file = file; ref.size = size; },
      });
      return ref;
    };

    const qr = this.dataSource.createQueryRunner();
    await qr.connect();

    try {
      const workspace = await qr.query(
        `SELECT name, description, "slaPolicy", metadata, "appName", "appSubtitle", logo, icon, "customDomain" FROM workspaces WHERE id = $1`, [workspaceId],
      );
      if (!workspace.length) throw new Error('Workspace not found');
      const ws = workspace[0];

      const members = await qr.query(`
        SELECT u.id, u.email, u."firstName", u."lastName", u."isActive", wm.role, wm."organizationId", wm."emailsDisabled", wm."emailsDisabledReason"
        FROM workspace_members wm JOIN users u ON u.id = wm."userId"
        WHERE wm."workspaceId" = $1
      `, [workspaceId]);

      const organizations = await qr.query(`
        SELECT id, name, description, notes, domains, reference, logo, icon, "createdAt"
        FROM organizations WHERE "workspaceId" = $1 AND "deletedAt" IS NULL
      `, [workspaceId]);

      const departments = await qr.query(`
        SELECT id, name, description, "newTicketAssignees", "createdAt"
        FROM departments WHERE "workspaceId" = $1 AND "deletedAt" IS NULL
      `, [workspaceId]);
      const departmentMembers = await qr.query(`
        SELECT dm."departmentId", dm."userId"
        FROM department_members dm JOIN departments d ON d.id = dm."departmentId"
        WHERE d."workspaceId" = $1 AND d."deletedAt" IS NULL
      `, [workspaceId]);
      const teams = await qr.query(`
        SELECT id, name, description, "createdAt"
        FROM teams WHERE "workspaceId" = $1 AND "deletedAt" IS NULL
      `, [workspaceId]);
      const teamMembers = await qr.query(`
        SELECT tm."teamId", tm."userId"
        FROM team_members tm JOIN teams t ON t.id = tm."teamId"
        WHERE t."workspaceId" = $1 AND t."deletedAt" IS NULL
      `, [workspaceId]);
      const ticketAssignees = await qr.query(`
        SELECT ta."ticketId", ta."userId", ta."teamId"
        FROM ticket_assignees ta JOIN tickets t ON t.id = ta."ticketId"
        WHERE t."workspaceId" = $1 ORDER BY ta."ticketId", ta.position
      `, [workspaceId]);
      const departmentTeams = await qr.query(`
        SELECT dt."departmentId", dt."teamId"
        FROM department_teams dt JOIN teams t ON t.id = dt."teamId"
        WHERE t."workspaceId" = $1 AND t."deletedAt" IS NULL
      `, [workspaceId]);

      const tags = await qr.query(
        `SELECT id, name, color, "createdAt" FROM tags WHERE "workspaceId" = $1`, [workspaceId],
      );

      const categories = await qr.query(
        `SELECT id, name, "nameLanguage", translations, slug, color, "createdAt" FROM ticket_categories WHERE "workspaceId" = $1`, [workspaceId],
      );

      const projects = await qr.query(`
        SELECT p.id, p.name, p.description, p."createdAt",
          COALESCE(array_agg(tc.slug) FILTER (WHERE tc.slug IS NOT NULL), '{}') AS "categorySlugs"
        FROM projects p
        LEFT JOIN project_categories pc ON pc."projectId" = p.id
        LEFT JOIN ticket_categories tc ON tc.id = pc."categoryId"
        WHERE p."workspaceId" = $1 AND p."deletedAt" IS NULL
        GROUP BY p.id
      `, [workspaceId]);

      // tickets.category was replaced by a categoryId FK; the export keeps the
      // slug so older files and newer ones describe the category the same way.
      const tickets = await qr.query(`
        SELECT t.id, t.name, t.description, t.priority, t.status, tc.slug AS category,
          t."reporterId", t."ticketNumber", t.reference, t."customFields",
          t."discardReason", t."firstResponseAt", t."resolvedAt",
          t."resolvedById", t."firstResponseBreached", t."resolutionBreached",
          t."organizationId", t."departmentId", t."projectId", t.source, t."registeredById", t."mailboxId",
          t."originDate", t."descriptionEditedAt", t."firstResolvedAt", t."reopenCount", t."lastReopen", t."createdAt", t."updatedAt", t."lastActivityAt",
          t."statusId", t."slaPausedAt", t."slaPausedSeconds", t."excludedFromMetrics", t."customerNotices", t."teamNotices", t."receivedAddress",
          COALESCE(array_agg(tt."tagsId") FILTER (WHERE tt."tagsId" IS NOT NULL), '{}') as "tagIds"
        FROM tickets t
        LEFT JOIN ticket_categories tc ON tc.id = t."categoryId"
        LEFT JOIN ticket_tag tt ON tt."ticketsId" = t.id
        WHERE t."workspaceId" = $1 AND t."deletedAt" IS NULL
        GROUP BY t.id, tc.id
        ORDER BY t."ticketNumber"
      `, [workspaceId]);

      const comments = await qr.query(`
        SELECT c.id, c.content, c."ticketId", c."authorId", c."automatedBy", c."mentionedUserIds", c.internal, c."createdAt"
        FROM comments c JOIN tickets t ON c."ticketId" = t.id
        WHERE t."workspaceId" = $1 AND t."deletedAt" IS NULL
      `, [workspaceId]);

      const descriptionEdits = await qr.query(`
        SELECT e.id, e."ticketId", e.content, e."editedById", e."createdAt"
        FROM ticket_description_edits e JOIN tickets t ON t.id = e."ticketId"
        WHERE t."workspaceId" = $1 AND t."deletedAt" IS NULL
        ORDER BY e."createdAt"
      `, [workspaceId]);

      const commentEdits = await qr.query(`
        SELECT e.id, e."commentId", e.content, e."editedById", e."createdAt"
        FROM comment_edits e
        JOIN comments c ON c.id = e."commentId"
        JOIN tickets t ON t.id = c."ticketId"
        WHERE t."workspaceId" = $1 AND t."deletedAt" IS NULL
        ORDER BY e."createdAt"
      `, [workspaceId]);

      const attachments = await qr.query(`
        SELECT a.id, a."fileName", a."originalName", a."mimeType", a.size, a."s3Key",
          a."ticketId", a."commentId", a."uploadedById", a."createdAt"
        FROM attachments a JOIN tickets t ON a."ticketId" = t.id
        WHERE t."workspaceId" = $1 AND t."deletedAt" IS NULL AND a."stagedAt" IS NULL
      `, [workspaceId]);

      const participants = await qr.query(`
        SELECT tp."ticketId", tp."userId", tp.role
        FROM ticket_participants tp JOIN tickets t ON tp."ticketId" = t.id
        WHERE t."workspaceId" = $1 AND t."deletedAt" IS NULL
      `, [workspaceId]);

      const teamParticipants = await qr.query(`
        SELECT ttp."ticketId", ttp."teamId", ttp.role
        FROM ticket_team_participants ttp JOIN tickets t ON ttp."ticketId" = t.id JOIN teams tm ON tm.id = ttp."teamId"
        WHERE t."workspaceId" = $1 AND t."deletedAt" IS NULL AND tm."deletedAt" IS NULL
      `, [workspaceId]);

      const emailQuotes = await qr.query(`
        SELECT q."ticketId", q."commentId", q.content, q.method
        FROM email_quotes q JOIN tickets t ON q."ticketId" = t.id
        WHERE t."workspaceId" = $1 AND t."deletedAt" IS NULL
      `, [workspaceId]);

      // Only the results of the descriptions as they are now: the others are never shown again
      const aiResults = (await qr.query(`
        SELECT r."ticketId", r."userId", r.kind, r.language, r.result, r.shared, r."sourceHash", r."createdAt", t.description
        FROM ticket_ai_results r JOIN tickets t ON r."ticketId" = t.id
        WHERE t."workspaceId" = $1 AND t."deletedAt" IS NULL AND r."commentId" IS NULL
        ORDER BY r."createdAt"
      `, [workspaceId])).filter((r: any) => r.sourceHash === aiSourceHash(r.description));

      const cannedResponses = await qr.query(
        `SELECT id, title, content, "createdAt" FROM canned_responses WHERE "workspaceId" = $1`, [workspaceId],
      );

      const customFields = await qr.query(
        `SELECT id, name, type, options, position, required, "createdAt" FROM custom_field_definitions WHERE "workspaceId" = $1`, [workspaceId],
      );

      const csatResponses = await qr.query(`
        SELECT cs.id, cs."ticketId", cs.rating, cs."respondedAt", cs."createdAt"
        FROM csat_responses cs WHERE cs."workspaceId" = $1
      `, [workspaceId]);

      const kbCategories = await qr.query(
        `SELECT id, name, slug, icon, position, "createdAt" FROM kb_categories WHERE "workspaceId" = $1 ORDER BY position`, [workspaceId],
      );

      const kbArticles = await qr.query(`
        SELECT id, title, slug, content, status, position, "categoryId", "createdById", "createdAt", "updatedAt"
        FROM kb_articles WHERE "workspaceId" = $1 ORDER BY position
      `, [workspaceId]);

      const auditLog = await qr.query(`
        SELECT a.action, a."entityType", a."entityId", a."userId", a.metadata,
          a.category, a.level, a.source, a."createdAt"
        FROM audit_log_entries a WHERE a."workspaceId" = $1 ORDER BY a."createdAt"
      `, [workspaceId]);

      // Workspace configuration. Only this workspace's mailboxes: the platform's system mailbox has no
      // workspace. Passwords and secrets are read only when the export carries them. API keys never
      // travel: they are credentials of this installation.
      const mailboxes = await qr.query(`
        SELECT id, address, type, "imapHost", "imapPort", "imapUser", ${includeCredentials ? '"imapPass", ' : ''}encryption,
          "imapFolder", "pollInterval", "addressMode", "acceptedAddresses", "customerNotices", "readFrom", "postProcessAction", "postProcessFolder",
          "sendMode", "smtpHost", "smtpPort", "smtpUser", ${includeCredentials ? '"smtpPass", ' : ''}"smtpEncryption", "fromName", "fromAddress",
          "saveSentCopy", "sentFolder"
        FROM mailboxes WHERE "workspaceId" = $1 ORDER BY "createdAt", id
      `, [workspaceId]);
      const emailRules = await qr.query(`
        SELECT id, name, position, "isActive", "stopProcessing", conditions, actions, "mailboxIds"
        FROM email_rules WHERE "workspaceId" = $1 ORDER BY position, "createdAt"
      `, [workspaceId]);
      const senders = await qr.query(`
        SELECT "smtpHost", "smtpPort", "smtpUser", ${includeCredentials ? '"smtpPass", ' : ''}"smtpFrom", encryption, "fromName", "fromEmail", "mailboxId"
        FROM workspace_email_senders WHERE "workspaceId" = $1
      `, [workspaceId]);
      const webhooks = await qr.query(`
        SELECT id, url, events, ${includeCredentials ? 'secret, ' : ''}"createdAt"
        FROM webhooks WHERE "workspaceId" = $1 ORDER BY "createdAt", id
      `, [workspaceId]);
      const ticketReference = await qr.query(
        `SELECT style, prefix, secret, "includeOrganization" FROM workspace_ticket_references WHERE "workspaceId" = $1`, [workspaceId],
      );
      const ticketStatuses = await qr.query(
        `SELECT id, behaviour, name, "nameLanguage", translations, color, position, "isDefault", "isActive", "isSystem" FROM ticket_statuses WHERE "workspaceId" = $1 ORDER BY position, id`,
        [workspaceId],
      );
      const emailTemplates = await qr.query(
        `SELECT kind, lang, "mailboxId", subject, headline, body, "before", "after" FROM email_templates WHERE "workspaceId" = $1 ORDER BY kind, "mailboxId" NULLS FIRST, lang`,
        [workspaceId],
      );
      const emailSettings = await qr.query(
        `SELECT phone, website, hours, "mailboxesWithOwnTemplates" FROM workspace_email_settings WHERE "workspaceId" = $1`, [workspaceId],
      );
      // For a ticket stored without its reference, the one the workspace showed for it
      const referenceFormat = ticketReferenceFormatOf(
        ticketReference.length ? new WorkspaceTicketReference({ workspaceId, ...ticketReference[0] }) : null,
      );
      const analytics = await qr.query(`
        SELECT provider, "serverUrl", "siteId", "useCookies", "trackEvents", "shareWithInstallation"
        FROM workspace_analytics_settings WHERE "workspaceId" = $1
      `, [workspaceId]);

      // An entity this workspace got from an import keeps the identity it had in the file, so the
      // next import elsewhere (or back where it came from) recognises it; anything else is its own
      // origin. The earliest link wins when several files brought the same entity.
      const links = await qr.query(`
        SELECT "entityType", "sourceId", "targetId" FROM workspace_import_links
        WHERE "workspaceId" = $1 ORDER BY "createdAt", id
      `, [workspaceId]);
      const originById = new Map<string, string>();
      for (const l of links) {
        const key = `${l.entityType}|${l.targetId}`;
        if (!originById.has(key)) originById.set(key, l.sourceId);
      }
      const originOf = (type: ImportLinkType, id: string) => originById.get(`${type}|${id}`) ?? id;

      // Every user the file refers to, members or not (former members, past authors, mentioned
      // people), is listed with an id and email so the import can map it. A user that no longer
      // exists is exported as a null email, never as its raw id.
      const users = new Map<string, any>(members.map((m: any) => [m.id, m]));
      const referenced = new Set<string>();
      const refer = (id: string | null | undefined) => { if (id && !users.has(id)) referenced.add(id); };
      for (const t of tickets) {
        refer(t.reporterId); refer(t.resolvedById); refer(t.registeredById);
        refer(t.lastReopen?.byId); refer(t.lastReopen?.previousResolvedById);
      }
      for (const c of comments) {
        c.mentionedUserIds = simpleArrayOf(c.mentionedUserIds);
        refer(c.authorId);
        for (const id of [...c.mentionedUserIds, ...extractMentions.execute(c.content ?? '')]) refer(id);
      }
      for (const a of attachments) refer(a.uploadedById);
      for (const dm of departmentMembers) refer(dm.userId);
      for (const d of departments) for (const a of d.newTicketAssignees ?? []) if (a.type === 'agent') refer(a.id);
      for (const tm of teamMembers) refer(tm.userId);
      for (const ta of ticketAssignees) if (ta.userId) refer(ta.userId);
      for (const e of [...descriptionEdits, ...commentEdits]) refer(e.editedById);
      for (const p of participants) refer(p.userId);
      for (const r of aiResults) refer(r.userId);
      for (const a of auditLog) refer(a.userId);
      for (const a of kbArticles) refer(a.createdById);
      if (referenced.size) {
        const others = await qr.query(
          `SELECT id, email, "firstName", "lastName", "isActive" FROM users WHERE id = ANY($1)`, [[...referenced]],
        );
        for (const u of others) users.set(u.id, { ...u, role: null });
      }
      const emailFor = (id: string | null) => (id ? users.get(id)?.email ?? null : null);

      return {
        version: CURRENT_VERSION,
        exportedAt: new Date().toISOString(),
        workspace: {
          name: ws.name,
          description: ws.description,
          slaPolicy: ws.slaPolicy,
          metadata: ws.metadata,
          appName: ws.appName ?? null,
          appSubtitle: ws.appSubtitle ?? null,
          logoFile: ws.logo ? imageFile(ws.logo, { kind: 'workspace-logo', id: null }) : null,
          iconFile: ws.icon ? imageFile(ws.icon, { kind: 'workspace-icon', id: null }) : null,
        },
        users: [...users.values()].map((u: any) => ({
          id: u.id,
          email: u.email,
          firstName: u.firstName,
          lastName: u.lastName,
          role: u.role,
          isActive: u.isActive !== false,
          ...(u.role ? { organizationId: u.organizationId ?? null } : {}),
          ...(u.role && u.emailsDisabled ? { emailsDisabled: true, emailsDisabledReason: u.emailsDisabledReason ?? null } : {}),
        })),
        departments: departments.map((d: any) => ({
          id: d.id,
          originId: originOf(LINK.department, d.id),
          name: d.name,
          description: d.description ?? null,
          memberEmails: departmentMembers
            .filter((dm: any) => dm.departmentId === d.id)
            .map((dm: any) => emailFor(dm.userId))
            .filter((email: string | null): email is string => !!email),
          teamIds: departmentTeams.filter((dt: any) => dt.departmentId === d.id).map((dt: any) => dt.teamId),
          newTicketAssignees: (d.newTicketAssignees ?? []).flatMap((a: any) => {
            if (a.type === 'team') return teams.some((t: any) => t.id === a.id) ? [{ type: 'team' as const, teamId: a.id }] : [];
            const email = emailFor(a.id);
            return email ? [{ type: 'agent' as const, email }] : [];
          }),
          createdAt: d.createdAt?.toISOString(),
        })),
        teams: teams.map((t: any) => ({
          id: t.id,
          originId: originOf(LINK.team, t.id),
          name: t.name,
          description: t.description ?? null,
          memberEmails: teamMembers
            .filter((tm: any) => tm.teamId === t.id)
            .map((tm: any) => emailFor(tm.userId))
            .filter((email: string | null): email is string => !!email),
          createdAt: t.createdAt?.toISOString(),
        })),
        organizations: organizations.map((o: any) => ({
          id: o.id,
          originId: originOf(LINK.organization, o.id),
          name: o.name,
          description: o.description ?? null,
          notes: o.notes ?? null,
          domains: o.domains ?? [],
          reference: o.reference ?? null,
          createdAt: o.createdAt?.toISOString(),
          logoFile: o.logo ? imageFile(o.logo, { kind: 'organization-logo', id: o.id }) : null,
          iconFile: o.icon ? imageFile(o.icon, { kind: 'organization-icon', id: o.id }) : null,
        })),
        tags: tags.map((t: any) => ({
          id: t.id,
          originId: originOf(LINK.tag, t.id),
          name: t.name,
          color: t.color,
          createdAt: t.createdAt?.toISOString(),
        })),
        categories: categories.map((c: any) => ({
          id: c.id,
          originId: originOf(LINK.category, c.id),
          name: c.name,
          nameLanguage: c.nameLanguage ?? null,
          translations: c.translations ?? {},
          slug: c.slug,
          color: c.color,
          createdAt: c.createdAt?.toISOString(),
        })),
        projects: projects.map((p: any) => ({
          id: p.id,
          originId: originOf(LINK.project, p.id),
          name: p.name,
          description: p.description ?? null,
          categorySlugs: p.categorySlugs ?? [],
          createdAt: p.createdAt?.toISOString(),
        })),
        tickets: tickets.map((t: any) => ({
          id: t.id,
          originId: originOf(LINK.ticket, t.id),
          name: t.name,
          description: t.description,
          priority: t.priority,
          status: t.status,
          category: t.category ?? null,
          reporterEmail: emailFor(t.reporterId)!,
          assignees: ticketAssignees.filter((a: any) => a.ticketId === t.id).flatMap((a: any) => {
            if (a.teamId) return [{ type: 'team' as const, teamId: a.teamId }];
            const email = emailFor(a.userId);
            return email ? [{ type: 'agent' as const, email }] : [];
          }),
          ticketNumber: t.ticketNumber,
          reference: t.reference ?? formatTicketReference(t.ticketNumber, referenceFormat),
          customFields: t.customFields ?? {},
          discardReason: t.discardReason,
          firstResponseAt: t.firstResponseAt?.toISOString() ?? null,
          resolvedAt: t.resolvedAt?.toISOString() ?? null,
          resolvedByEmail: emailFor(t.resolvedById),
          firstResponseBreached: t.firstResponseBreached ?? false,
          resolutionBreached: t.resolutionBreached ?? false,
          tagIds: t.tagIds,
          organizationId: t.organizationId ?? null,
          departmentId: t.departmentId ?? null,
          projectId: t.projectId ?? null,
          source: t.source ?? 'ui',
          mailboxOriginId: t.mailboxId ? originOf(LINK.mailbox, t.mailboxId) : null,
          registeredByEmail: emailFor(t.registeredById),
          originDate: t.originDate?.toISOString() ?? null,
          descriptionEditedAt: t.descriptionEditedAt?.toISOString() ?? null,
          firstResolvedAt: t.firstResolvedAt?.toISOString() ?? null,
          reopenCount: t.reopenCount ?? 0,
          lastReopen: t.lastReopen
            ? {
              byEmail: emailFor(t.lastReopen.byId),
              at: t.lastReopen.at,
              reason: t.lastReopen.reason,
              note: t.lastReopen.note ?? '',
              fromStatus: t.lastReopen.fromStatus,
              previousResolvedByEmail: emailFor(t.lastReopen.previousResolvedById),
              previousResolvedAt: t.lastReopen.previousResolvedAt ?? null,
            }
            : null,
          statusId: t.statusId,
          slaPausedAt: t.slaPausedAt?.toISOString() ?? null,
          slaPausedSeconds: t.slaPausedSeconds ?? 0,
          excludedFromMetrics: t.excludedFromMetrics === true,
          customerNotices: cleanCustomerNotices(t.customerNotices),
          teamNotices: cleanTeamNotices(t.teamNotices),
          receivedAddress: t.receivedAddress ?? null,
          createdAt: t.createdAt?.toISOString() ?? null,
          updatedAt: t.updatedAt?.toISOString() ?? null,
          lastActivityAt: t.lastActivityAt?.toISOString() ?? null,
        })),
        comments: comments.map((c: any) => ({
          id: c.id,
          originId: originOf(LINK.comment, c.id),
          content: c.content,
          ticketId: c.ticketId,
          authorEmail: emailFor(c.authorId),
          automatedBy: c.automatedBy ?? null,
          internal: c.internal === true,
          mentionedUserIds: c.mentionedUserIds,
          createdAt: c.createdAt?.toISOString(),
        })),
        descriptionEdits: descriptionEdits.map((e: any) => ({
          id: e.id,
          originId: originOf(LINK.descriptionEdit, e.id),
          ticketId: e.ticketId,
          content: e.content,
          editedByEmail: emailFor(e.editedById),
          createdAt: e.createdAt?.toISOString(),
        })),
        commentEdits: commentEdits.map((e: any) => ({
          id: e.id,
          originId: originOf(LINK.commentEdit, e.id),
          commentId: e.commentId,
          content: e.content,
          editedByEmail: emailFor(e.editedById),
          createdAt: e.createdAt?.toISOString(),
        })),
        attachments: attachments.map((a: any) => {
          const attachment = {
            id: a.id,
            originId: originOf(LINK.attachment, a.id),
            fileName: a.fileName,
            originalName: a.originalName,
            mimeType: a.mimeType,
            size: a.size,
            file: null as string | null,
            ticketId: a.ticketId,
            commentId: a.commentId,
            uploadedByEmail: emailFor(a.uploadedById),
            createdAt: a.createdAt?.toISOString(),
          };
          references.push({
            storageKey: a.s3Key,
            missing: { kind: 'attachment', id: a.id, fileName: a.originalName },
            // The size becomes that of the bytes actually carried, which the import records
            apply: (file, size) => { attachment.file = file; if (size !== null) attachment.size = size; },
          });
          return attachment;
        }),
        participants: participants.map((p: any) => ({
          ticketId: p.ticketId,
          userEmail: emailFor(p.userId),
          role: p.role,
        })),
        teamParticipants: teamParticipants.map((p: any) => ({ ticketId: p.ticketId, teamId: p.teamId, role: p.role })),
        emailQuotes: emailQuotes.map((q: any) => ({
          ticketId: q.ticketId,
          commentId: q.commentId,
          content: q.content,
          method: q.method,
        })),
        aiResults: aiResults.map((r: any) => ({
          ticketId: r.ticketId,
          userEmail: emailFor(r.userId),
          kind: r.kind,
          language: r.language,
          result: r.result,
          shared: r.shared,
          createdAt: r.createdAt?.toISOString(),
        })),
        cannedResponses: cannedResponses.map((cr: any) => ({
          id: cr.id,
          originId: originOf(LINK.cannedResponse, cr.id),
          title: cr.title,
          content: cr.content,
          createdAt: cr.createdAt?.toISOString(),
        })),
        customFields: customFields.map((cf: any) => ({
          id: cf.id,
          originId: originOf(LINK.customField, cf.id),
          name: cf.name,
          type: cf.type,
          options: cf.options,
          position: cf.position,
          required: cf.required,
          createdAt: cf.createdAt?.toISOString(),
        })),
        csatResponses: csatResponses.map((cs: any) => ({
          id: cs.id,
          ticketId: cs.ticketId,
          rating: cs.rating,
          respondedAt: cs.respondedAt?.toISOString() ?? null,
          createdAt: cs.createdAt?.toISOString(),
        })),
        kbCategories: kbCategories.map((c: any) => ({
          id: c.id,
          originId: originOf(LINK.kbCategory, c.id),
          name: c.name,
          slug: c.slug,
          icon: c.icon ?? null,
          position: c.position,
          createdAt: c.createdAt?.toISOString(),
        })),
        kbArticles: kbArticles.map((a: any) => ({
          id: a.id,
          originId: originOf(LINK.kbArticle, a.id),
          title: a.title,
          slug: a.slug,
          content: a.content,
          status: a.status,
          position: a.position,
          categoryId: a.categoryId,
          createdByEmail: emailFor(a.createdById),
          createdAt: a.createdAt?.toISOString(),
          updatedAt: a.updatedAt?.toISOString() ?? null,
        })),
        auditLog: auditLog.map((a: any) => ({
          action: a.action,
          entityType: a.entityType,
          entityId: a.entityId,
          userEmail: emailFor(a.userId),
          metadata: a.metadata,
          category: a.category,
          level: a.level,
          source: a.source ?? null,
          createdAt: a.createdAt?.toISOString(),
        })),
        mailboxes: mailboxes.map((m: any) => ({
          id: m.id,
          originId: originOf(LINK.mailbox, m.id),
          address: m.address,
          type: m.type,
          imapHost: m.imapHost ?? null,
          imapPort: m.imapPort ?? null,
          imapUser: m.imapUser ?? null,
          ...(includeCredentials ? { imapPass: this.plain(m.imapPass) } : {}),
          encryption: m.encryption,
          imapFolder: m.imapFolder ?? null,
          pollInterval: m.pollInterval ?? null,
          addressMode: m.addressMode,
          acceptedAddresses: Array.isArray(m.acceptedAddresses) ? m.acceptedAddresses : [],
          customerNotices: { muted: cleanCustomerNotices(m.customerNotices).muted },
          readFrom: m.readFrom ? new Date(m.readFrom).toISOString() : null,
          postProcessAction: m.postProcessAction,
          postProcessFolder: m.postProcessFolder ?? null,
          sendMode: m.sendMode ?? 'workspace',
          smtpHost: m.smtpHost ?? null,
          smtpPort: m.smtpPort ?? null,
          smtpUser: m.smtpUser ?? null,
          ...(includeCredentials ? { smtpPass: this.plain(m.smtpPass) } : {}),
          smtpEncryption: m.smtpEncryption ?? null,
          fromName: m.fromName ?? null,
          fromAddress: m.fromAddress ?? null,
          saveSentCopy: m.saveSentCopy === true,
          sentFolder: m.sentFolder ?? null,
        })),
        emailRules: emailRules.map((r: any) => ({
          id: r.id,
          originId: originOf(LINK.emailRule, r.id),
          name: r.name,
          position: r.position,
          isActive: r.isActive !== false,
          stopProcessing: r.stopProcessing === true,
          conditions: Array.isArray(r.conditions) ? r.conditions : [],
          actions: Array.isArray(r.actions) ? r.actions : [],
          mailboxOriginIds: (Array.isArray(r.mailboxIds) ? r.mailboxIds : []).map((id: string) => originOf(LINK.mailbox, id)),
        })),
        emailSender: senders.length ? this.exportedSender(senders[0], mailboxes, includeCredentials, (id) => originOf(LINK.mailbox, id)) : null,
        webhooks: webhooks.map((w: any) => ({
          id: w.id,
          originId: originOf(LINK.webhook, w.id),
          url: w.url,
          events: simpleArrayOf(w.events),
          ...(includeCredentials ? { secret: this.plain(w.secret) ?? '' } : {}),
        })),
        customDomain: ws.customDomain ?? null,
        analytics: analytics.length
          ? {
            provider: analytics[0].provider ?? null,
            serverUrl: analytics[0].serverUrl ?? null,
            siteId: analytics[0].siteId ?? null,
            useCookies: analytics[0].useCookies === true,
            trackEvents: analytics[0].trackEvents !== false,
            shareWithInstallation: analytics[0].shareWithInstallation !== false,
          }
          : null,
        // The key is not a credential: it only orders the references, and without it a workspace
        // moved elsewhere would show different ones
        ticketReference: ticketReference.length
          ? {
            style: ticketReference[0].style,
            prefix: ticketReference[0].prefix,
            secret: ticketReference[0].secret ?? null,
            includeOrganization: ticketReference[0].includeOrganization === true,
          }
          : null,
        ticketStatuses: ticketStatuses.map((s: any) => ({
          id: s.id,
          behaviour: s.behaviour,
          name: s.name ?? null,
          nameLanguage: s.nameLanguage ?? null,
          translations: s.translations ?? {},
          color: s.color,
          position: s.position,
          isDefault: s.isDefault,
          isActive: s.isActive,
          isSystem: s.isSystem,
        })),
        emailTemplates: this.exportedEmailTemplates(emailTemplates, emailSettings[0] ?? null, (id) => originOf(LINK.mailbox, id)),
        credentialsIncluded: includeCredentials,
      };
    } finally {
      await qr.release();
    }
  }
}
