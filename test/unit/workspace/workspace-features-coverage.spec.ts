import 'reflect-metadata';
import * as fs from 'fs';
import * as path from 'path';
import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { ACCEPTS_API_KEY } from '../../../src/shared/nest/decorators/api-key-auth.decorator';
import { WorkspaceFeature } from '../../../src/workspace/domain/workspace-features';
import { REQUIRED_FEATURE, WITHOUT_FEATURE } from '../../../src/workspace/infrastructure/nest/decorators/requires-feature.decorator';

/*
 * Forgetting to guard a place where a feature is used must not go unnoticed: every route about a feature
 * says which one it requires, or why it works without it, and every source file that reads what a
 * feature keeps is listed here with how it behaves in a workspace without it. A new route or file fails
 * this test until someone has thought about it.
 */

const SRC = path.join(__dirname, '../../../src');
const F = WorkspaceFeature;

function files(dir = SRC): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? files(full) : entry.name.endsWith('.ts') ? [full] : [];
  });
}

interface Route { name: string; route: string; method: string; feature?: WorkspaceFeature; without?: string; apiKey: boolean }

function routes(): Route[] {
  const found: Route[] = [];
  for (const file of files().filter((f) => f.endsWith('.controller.ts'))) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    for (const controller of Object.values(require(file)) as any[]) {
      if (typeof controller !== 'function' || Reflect.getMetadata(PATH_METADATA, controller) === undefined) continue;
      const base = [Reflect.getMetadata(PATH_METADATA, controller)].flat()[0] as string;
      for (const name of Object.getOwnPropertyNames(controller.prototype)) {
        const handler = controller.prototype[name];
        if (typeof handler !== 'function' || Reflect.getMetadata(METHOD_METADATA, handler) === undefined) continue;
        const own = [Reflect.getMetadata(PATH_METADATA, handler)].flat()[0] as string;
        found.push({
          name: `${controller.name}.${name}`,
          route: `/${base}/${own}`.replace(/\/+/g, '/').replace(/(.)\/$/, '$1'),
          method: RequestMethod[Reflect.getMetadata(METHOD_METADATA, handler)],
          feature: Reflect.getMetadata(REQUIRED_FEATURE, handler) ?? Reflect.getMetadata(REQUIRED_FEATURE, controller),
          without: Reflect.getMetadata(WITHOUT_FEATURE, handler),
          apiKey: !!(Reflect.getMetadata(ACCEPTS_API_KEY, handler) ?? Reflect.getMetadata(ACCEPTS_API_KEY, controller)),
        });
      }
    }
  }
  return found;
}

/** Which feature a route is about, by its address. */
const ROUTES: Record<WorkspaceFeature, RegExp> = {
  [F.CUSTOM_DOMAIN]: /custom-domain/,
  [F.BRAND_COLORS]: /palette|colou?rs/,
  [F.EMAIL_TEMPLATES]: /email-templates/,
  [F.SLA]: /\/sla\b/,
  [F.SURVEYS]: /csat|survey/,
  [F.CUSTOM_FIELDS]: /custom-field/,
  [F.API]: /^\/api\/v1|api-keys/,
  [F.WEBHOOKS]: /webhook/,
  [F.AI]: /^\/ai\/|\/ai-/,
};

/** Routes about a feature without the decorator, and why. */
const UNDECORATED: Record<string, string> = {
  'CsatController.show': 'A survey already sent can be answered',
  'CsatController.submit': 'A survey already sent can be answered',
  'PortalController.getCustomFields': 'Public: answers that there are none (checked in the handler)',
  'TicketController.listAiResults': 'What the AI made before stays readable; nothing asks the AI',
  'TicketController.shareAiResult': 'About a result made before; nothing asks the AI',
  'TicketController.removeAiResult': 'About a result made before; nothing asks the AI',
  'AiUsageController.workspace': 'What was used before',
  'AiUsageController.system': "The installation's, for its administrators",
};
const INSTALLATION = /^\/(system|admin)\//;

/** What reads what a feature keeps, and how each file behaves in a workspace without the feature. */
const SOURCES: Record<WorkspaceFeature, { marks: RegExp; own?: RegExp; places: Record<string, string> }> = {
  [F.CUSTOM_DOMAIN]: {
    marks: /customDomainVerified|findByCustomDomain|isCustomDomainTrusted|findWithVerifiedCustomDomain/,
    own: /^workspace\/domain\/services\/workspace-(confirm|verify|recheck|set)-custom-domain|^workspace\/domain\/services\/workspace-custom-domain-/,
    places: {
      'workspace/application/queries/get-workspace.query.ts': 'settings: what is saved, and until when it redirects',
      'workspace/application/queries/list-workspaces.query.ts': 'what is saved',
      'workspace/application/queries/list-workspace-directory.query.ts': 'what is saved, for the administrators',
      'workspace/infrastructure/nest/services/workspace-feature-access.ts': 'answers it',
      'workspace/infrastructure/nest/services/custom-domain-check.scheduler.ts': 'starts the redirects, checks in silence',
      'workspace/infrastructure/nest/controllers/domain-check.controller.ts': 'redirects, then nothing',
      'workspace/infrastructure/nest/controllers/workspace.controller.ts': 'routes decorated; the answer of setting one',
      'workspace/domain/services/workspace-import.ts': 'kept, unverified',
      'user/infrastructure/nest/controllers/auth.controller.ts': 'links and sign-ins go to the installation',
      'user/domain/services/user-session-handoff-audience.ts': 'no session is handed over to it',
      'config/domain/services/brand-icon-find.ts': "the installation's icon",
      'shared/infrastructure/nest/cors.ts': 'allowed while it redirects',
      'shared/infrastructure/workspace-frontend-resolver.ts': 'links go to the installation',
    },
  },
  [F.BRAND_COLORS]: {
    marks: /\.palette\b/,
    own: /^workspace\/(domain\/services\/workspace-update-palette|application\/commands\/update-workspace-palette)/,
    places: {
      'workspace/domain/workspace-effective-palette.ts': 'answers it',
      'workspace/application/queries/get-workspace.query.ts': 'default colours, the saved ones apart',
      'workspace/application/queries/list-workspace-directory.query.ts': 'what is saved, for the administrators',
      'workspace/domain/services/workspace-import.ts': 'kept',
      'workspace/infrastructure/nest/controllers/workspace.controller.ts': 'route decorated',
    },
  },
  [F.EMAIL_TEMPLATES]: {
    marks: /EmailTemplateRepository|WorkspaceEmailSettingsRepository|email_templates/,
    own: /^email-template\/(domain|application)\//,
    places: {
      'email-template/infrastructure/nest/services/customer-email-text.service.ts': "every customer email: the app's text, with the workspace's footer",
      'email-template/infrastructure/nest/controllers/email-template.controller.ts': 'routes decorated',
      'workspace/domain/services/workspace-import.ts': 'kept',
      'workspace/domain/services/workspace-export.ts': 'always exported',
    },
  },
  [F.SLA]: {
    marks: /slaPolicy|ticket\.slaBreached/,
    own: /^workspace\/(domain\/services\/workspace-update-sla-policy|application\/commands\/update-sla-policy)/,
    places: {
      'ticket/infrastructure/nest/services/sla-breach-checker.service.ts': 'not measured; the clocks move on when it is back',
      'ticket/infrastructure/nest/notices/sla-breach-notice.listener.ts': 'only what the checker finds',
      'email/domain/events.ts': 'the shape of that event',
      'matrix/infrastructure/nest/services/matrix-notice.service.ts': 'only what the checker finds',
      'report/application/queries/get-workspace-report.query.ts': 'what was measured, without the time it was not',
      'workspace/infrastructure/nest/controllers/workspace.controller.ts': 'routes decorated',
      'workspace/domain/services/workspace-import.ts': 'kept',
      'workspace/domain/workspace-export.ts': 'always exported',
      'workspace/domain/services/workspace-export.ts': 'always exported',
    },
  },
  [F.SURVEYS]: {
    marks: /CsatResponseRepository|csat_responses/,
    own: /^csat\/domain\//,
    places: {
      'email/handlers/csat-survey.handler.ts': 'no survey is created or sent',
      'csat/infrastructure/nest/controllers/csat.controller.ts': 'a survey already sent can be answered',
      'report/application/queries/get-workspace-report.query.ts': 'the answers there are',
      'report/application/queries/get-user-stats.query.ts': 'the answers there are',
      'report/application/queries/get-team-stats.query.ts': 'the answers there are',
      'workspace/domain/services/workspace-import.ts': 'kept',
      'workspace/domain/services/workspace-export.ts': 'always exported',
    },
  },
  [F.CUSTOM_FIELDS]: {
    marks: /CustomFieldDefinitionRepository|custom_field_definitions/,
    own: /^custom-field\/(domain\/(repositories|services\/custom-field-definition-)|application)/,
    places: {
      'custom-field/domain/services/custom-field-validate-values.ts': 'none asked for on creation, changes refused',
      'custom-field/infrastructure/nest/controllers/custom-field-definition.controller.ts': 'routes decorated',
      'email-inbound/domain/services/email-rule-effects-apply.ts': 'the action is skipped and logged',
      'email-inbound/infrastructure/imap/imap-polling.service.ts': 'only hands it to the rules',
      'email-rule/infrastructure/typeorm/repositories/typeorm-email-rule-references.ts': 'a rule may keep the action, which is skipped',
      'api/infrastructure/nest/controllers/api.controller.ts': 'through custom-field-validate-values',
      'ticket/infrastructure/nest/controllers/ticket.controller.ts': 'through custom-field-validate-values',
      'ticket/infrastructure/nest/controllers/portal.controller.ts': 'none asked for; the values a ticket has, shown',
      'workspace/domain/services/workspace-import.ts': 'kept',
      'workspace/domain/services/workspace-export.ts': 'always exported',
    },
  },
  [F.API]: {
    marks: /ApiKeyRepository|ACCEPTS_API_KEY/,
    own: /^api-key\/(domain|application)\//,
    places: {
      'shared/nest/guards/api-key-auth.guard.ts': 'signs the key in; every route that takes one is decorated (below)',
      'shared/nest/decorators/api-key-auth.decorator.ts': 'the mark itself',
      'api-key/infrastructure/nest/controllers/api-key.controller.ts': 'routes decorated',
    },
  },
  [F.WEBHOOKS]: {
    marks: /WebhookRepository|\bwebhooks WHERE|INTO webhooks/,
    own: /^webhook\/(domain|application)\//,
    places: {
      'webhook/infrastructure/nest/services/webhook-delivery.service.ts': 'nothing sent nor kept for later',
      'webhook/infrastructure/nest/controllers/webhook.controller.ts': 'routes decorated',
      'workspace/domain/services/workspace-import.ts': 'kept',
      'workspace/domain/services/workspace-export.ts': 'always exported',
    },
  },
  [F.AI]: {
    marks: /AI_SERVICE|\bAIService\b|ImproveText|TranslateText/,
    own: /^ai\/(domain|application|ai\.constants|infrastructure\/[^/]+\.ts)/,
    places: { 'ai/infrastructure/nest/controllers/ai.controller.ts': 'routes decorated; nothing else asks the AI' },
  },
};

/** Declares or stores, and decides nothing. */
const PLUMBING = /\.module\.ts$|\/typeorm\/(models|repositories)\/(?!typeorm-email-rule-references)|^database\/|\/entities\/|\/dto\/|\/domain\/repositories\/|^changelog\//;

describe('Workspace features: nothing left out', () => {
  const all = routes();

  it('finds the routes', () => expect(all.length).toBeGreaterThan(250));

  it.each(Object.values(F))('every route about %s requires it, or says why not', (feature) => {
    const about = all.filter((r) => ROUTES[feature].test(r.route) && !INSTALLATION.test(r.route));
    expect(about.length).toBeGreaterThan(0);
    expect(about.filter((r) => r.feature !== feature && !UNDECORATED[r.name]).map((r) => `${r.method} ${r.route} (${r.name})`)).toEqual([]);
  });

  it('every route that takes an API key requires the API, none excepted', () => {
    const open = all.filter((r) => r.apiKey);
    expect(open.length).toBeGreaterThan(8);
    expect(open.filter((r) => r.feature !== F.API || r.without).map((r) => r.name)).toEqual([]);
  });

  it('a decorated route names its workspace, for the interceptor to know which one is asked', () => {
    const blind = all.filter((r) => r.feature && !r.apiKey && !r.route.includes(':slug')).map((r) => r.name);
    // Its body carries workspaceSlug
    expect(blind).toEqual(['AIController.requestTicketResult']);
  });

  it('only reading, looking and taking away work without the feature, and the email footer, which every workspace has', () => {
    expect(all.filter((r) => r.without && r.method !== 'GET' && r.method !== 'DELETE').map((r) => r.name).sort())
      .toEqual(['EmailTemplateController.preview', 'EmailTemplateController.updateFooter', 'WorkspaceController.setCustomDomain']);
  });

  it('has no exception for a route that is gone', () => {
    expect(Object.keys(UNDECORATED).filter((name) => !all.some((r) => r.name === name))).toEqual([]);
  });

  it.each(Object.values(F))('every file that uses %s is accounted for', (feature) => {
    const { marks, own, places } = SOURCES[feature];
    const using = files().filter((f) => marks.test(fs.readFileSync(f, 'utf8'))).map((f) => path.relative(SRC, f).split(path.sep).join('/'))
      .filter((f) => !PLUMBING.test(f) && !own?.test(f));
    expect(using.sort()).toEqual(Object.keys(places).sort());
  });
});
