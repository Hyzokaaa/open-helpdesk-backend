import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ApiKeyScope } from '../../../../api-key/domain/enums/api-key-scope.enum';
import { WorkspaceFeatureUseRepository } from '../../../domain/repositories/workspace-feature-use.repository';
import { CUSTOM_DOMAIN_REDIRECT_DAYS } from '../../../domain/services/workspace-custom-domain-state';
import { WorkspaceFeatureUse } from '../../../domain/workspace-feature-use';
import { WorkspaceFeature } from '../../../domain/workspace-features';

interface Row {
  workspaceId: string;
  count: number;
  domain?: string;
  verified?: boolean;
  signsPeopleIn?: boolean;
}

/**
 * How to tell what a workspace has of each feature: a query over the workspaces in $1 that gives a row
 * for those that have something ($2: now, where it is used). A feature added to the core does not
 * compile until it says here how it is told.
 */
const QUERIES: Record<WorkspaceFeature, string> = {
  [WorkspaceFeature.CUSTOM_DOMAIN]: `SELECT id AS "workspaceId", 1 AS count, "customDomain" AS domain, "customDomainVerified" AS verified
    FROM workspaces WHERE id = ANY($1) AND "customDomain" IS NOT NULL`,
  [WorkspaceFeature.BRAND_COLORS]: `SELECT id AS "workspaceId", 1 AS count FROM workspaces WHERE id = ANY($1) AND metadata->>'palette' IS NOT NULL`,
  // Each email with its own wording, whatever its languages; an address's only while it uses its own
  [WorkspaceFeature.EMAIL_TEMPLATES]: `SELECT t."workspaceId", COUNT(DISTINCT (t.kind, t."mailboxId"))::int AS count
    FROM email_templates t LEFT JOIN workspace_email_settings s ON s."workspaceId" = t."workspaceId"
    WHERE t."workspaceId" = ANY($1) AND (t."mailboxId" IS NULL OR s."mailboxesWithOwnTemplates" ? t."mailboxId")
    GROUP BY t."workspaceId"`,
  // Some target set, for any priority
  [WorkspaceFeature.SLA]: `SELECT id AS "workspaceId", 1 AS count FROM workspaces
    WHERE id = ANY($1) AND jsonb_path_exists("slaPolicy", '$.*.* ? (@.type() == "number")')`,
  // Nothing to set up: they are in use once one has been sent
  [WorkspaceFeature.SURVEYS]: `SELECT id AS "workspaceId", 1 AS count FROM workspaces w
    WHERE id = ANY($1) AND EXISTS (SELECT 1 FROM csat_responses c WHERE c."workspaceId" = w.id)`,
  [WorkspaceFeature.CUSTOM_FIELDS]: `SELECT "workspaceId", COUNT(*)::int AS count FROM custom_field_definitions
    WHERE "workspaceId" = ANY($1) GROUP BY "workspaceId"`,
  [WorkspaceFeature.API]: `SELECT "workspaceId", COUNT(*)::int AS count, BOOL_OR('${ApiKeyScope.AUTH_EXCHANGE}' = ANY(string_to_array(scopes, ','))) AS "signsPeopleIn"
    FROM api_keys WHERE "workspaceId" = ANY($1) AND ("expiresAt" IS NULL OR "expiresAt" > $2) GROUP BY "workspaceId"`,
  [WorkspaceFeature.WEBHOOKS]: `SELECT "workspaceId", COUNT(*)::int AS count FROM webhooks
    WHERE "workspaceId" = ANY($1) AND "isActive" GROUP BY "workspaceId"`,
  // Nothing to set up either: whoever has asked it for something
  [WorkspaceFeature.AI]: `SELECT DISTINCT "workspaceId", 1 AS count FROM ai_usage WHERE "workspaceId" = ANY($1) AND count > 0`,
};

/** Reads it from every table a feature keeps things in, for the installation that has to say what a workspace would miss. */
@Injectable()
export class TypeOrmWorkspaceFeatureUseRepository implements WorkspaceFeatureUseRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async findByWorkspaceIds(workspaceIds: string[], now: Date): Promise<Map<string, WorkspaceFeatureUse[]>> {
    const uses = new Map<string, WorkspaceFeatureUse[]>(workspaceIds.map((id) => [id, []]));
    if (workspaceIds.length === 0) return uses;
    for (const feature of Object.values(WorkspaceFeature)) {
      const query = QUERIES[feature];
      const rows: Row[] = await this.dataSource.query(query, query.includes('$2') ? [workspaceIds, now] : [workspaceIds]);
      for (const row of rows) uses.get(row.workspaceId)?.push(toUse(feature, row));
    }
    return uses;
  }
}

function toUse(feature: WorkspaceFeature, row: Row): WorkspaceFeatureUse {
  return {
    feature,
    count: row.count,
    ...(row.domain ? { domain: { name: row.domain, verified: !!row.verified, redirectDays: CUSTOM_DOMAIN_REDIRECT_DAYS } } : {}),
    ...(row.signsPeopleIn ? { signsPeopleIn: true } : {}),
  };
}
