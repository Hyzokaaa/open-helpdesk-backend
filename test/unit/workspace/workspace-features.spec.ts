import 'reflect-metadata';
import { ExecutionContext, NotFoundException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { of } from 'rxjs';
import { FakeWorkspaceFeatures, REFUSAL_CODE, featureAccess, without, EVERY_FEATURE } from '../../helpers/workspace-features';
import { MockWorkspaceFeaturePauseRepository } from '../../mocks/mock-workspace-feature-pause.repository';
import { MockWorkspaceRepository } from '../../mocks/mock-workspace.repository';
import { MockWorkspaceMemberRepository } from '../../mocks/mock-workspace-member.repository';
import { MockAuditLogRepository } from '../../mocks/mock-audit-log.repository';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';
import { FakeEventPublisher } from '../../mocks/fake-event-publisher';
import { MockProjectRepository } from '../../mocks/mock-project.repository';
import { MockTicketParticipantRepository } from '../../mocks/mock-ticket-participant.repository';
import { MockDepartmentMemberRepository, departmentAgentsOf } from '../../mocks/mock-department.repository';
import { AccessDeniedError } from '../../../src/shared/domain/errors';
import { DomainExceptionFilter } from '../../../src/shared/nest/filters/domain-exception.filter';
import { WorkspaceFrontendResolver } from '../../../src/shared/infrastructure/workspace-frontend-resolver';
import { Workspace } from '../../../src/workspace/domain/entities/workspace';
import { WorkspaceMember } from '../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../src/workspace/domain/enums/workspace-role.enum';
import { WorkspaceFeature, WorkspaceFeatureUnavailableError } from '../../../src/workspace/domain/workspace-features';
import { EnsureWorkspacePermission } from '../../../src/workspace/domain/services/workspace-ensure-permission';
import { GetWorkspaceQuery } from '../../../src/workspace/application/queries/get-workspace.query';
import { ListWorkspacesQuery } from '../../../src/workspace/application/queries/list-workspaces.query';
import { WorkspaceFeatureInterceptor } from '../../../src/workspace/infrastructure/nest/interceptors/workspace-feature.interceptor';
import { WorkspaceFeatureAccess } from '../../../src/workspace/infrastructure/nest/services/workspace-feature-access';
import { DomainCheckController } from '../../../src/workspace/infrastructure/nest/controllers/domain-check.controller';
import { CustomDomainCheckScheduler } from '../../../src/workspace/infrastructure/nest/services/custom-domain-check.scheduler';
import { ResolveHandoffAudience } from '../../../src/user/domain/services/user-session-handoff-audience';
import { ApiController } from '../../../src/api/infrastructure/nest/controllers/api.controller';
import { AIController } from '../../../src/ai/infrastructure/nest/controllers/ai.controller';
import { WebhookController } from '../../../src/webhook/infrastructure/nest/controllers/webhook.controller';
import { WebhookDeliveryService } from '../../../src/webhook/infrastructure/nest/services/webhook-delivery.service';
import { CustomerEmailTextService } from '../../../src/email-template/infrastructure/nest/services/customer-email-text.service';
import { EmailTemplate } from '../../../src/email-template/domain/entities/email-template';
import { SlaBreachCheckerService } from '../../../src/ticket/infrastructure/nest/services/sla-breach-checker.service';
import { ValidateCustomFieldValues } from '../../../src/custom-field/domain/services/custom-field-validate-values';
import { CustomFieldDefinition } from '../../../src/custom-field/domain/entities/custom-field-definition';
import { CustomFieldType } from '../../../src/custom-field/domain/enums/custom-field-type.enum';
import { ApplyEmailRuleEffects } from '../../../src/email-inbound/domain/services/email-rule-effects-apply';
import { TicketCustomerNotice } from '../../../src/ticket/domain/enums/ticket-customer-notice.enum';

const F = WorkspaceFeature;
const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-23T12:00:00Z');
const later = (days: number) => new Date(NOW.getTime() + days * DAY);
const INSTALLATION = 'https://app.example.com';

const workspace = () => new Workspace({
  id: 'ws-1', name: 'Acme', slug: 'acme', description: '', palette: 'purple', appName: 'Acme Help', logo: 'logo.png',
  customDomain: 'help.acme.com', customDomainVerified: true, domainVerificationToken: 'oh-verify=x',
});

describe('A route that requires a feature', () => {
  let workspaces: MockWorkspaceRepository;
  let members: MockWorkspaceMemberRepository;

  beforeEach(() => {
    workspaces = new MockWorkspaceRepository();
    workspaces.seed(workspace());
    members = new MockWorkspaceMemberRepository();
    members.seed(new WorkspaceMember({ id: 'm1', workspaceId: 'ws-1', userId: 'agent', role: WorkspaceRole.AGENT }));
    members.seed(new WorkspaceMember({ id: 'm2', workspaceId: 'ws-1', userId: 'customer', role: WorkspaceRole.USER }));
  });

  async function call(features: WorkspaceFeatureAccess, controller: any, handler: string, request: object): Promise<string> {
    const context = {
      getType: () => 'http', getClass: () => controller, getHandler: () => controller.prototype[handler],
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    let reached = false;
    try {
      await new WorkspaceFeatureInterceptor(new Reflector(), features, workspaces as any, members as any)
        .intercept(context, { handle: () => { reached = true; return of(null); } });
    } catch (error) {
      expect(reached).toBe(false);
      return error instanceof WorkspaceFeatureUnavailableError ? `${error.code}:${error.feature}` : (error as Error).constructor.name;
    }
    return 'handled';
  }

  const agent = { user: { userId: 'agent' }, params: { slug: 'acme' } };
  const key = { user: { userId: 'agent', apiKeyId: 'k-1', workspaceId: 'ws-1' }, params: {} };

  it('is refused without it, for staff, an API key made before and a system administrator alike', async () => {
    expect(await call(without(F.WEBHOOKS), WebhookController, 'create', agent)).toBe(`${REFUSAL_CODE}:webhooks`);
    expect(await call(without(F.WEBHOOKS), WebhookController, 'create', { user: { userId: 'root', isSystemAdmin: true }, params: { slug: 'acme' } })).toBe(`${REFUSAL_CODE}:webhooks`);
    expect(await call(without(F.API), ApiController, 'listTickets', key)).toBe(`${REFUSAL_CODE}:api`);
    expect(await call(without(F.API), ApiController, 'exchangeToken', key)).toBe(`${REFUSAL_CODE}:api`);
    expect(await call(without(F.AI), AIController, 'requestTicketResult', { user: { userId: 'agent' }, params: {}, body: { workspaceSlug: 'acme' } })).toBe(`${REFUSAL_CODE}:ai`);
  });

  it('says nothing of what the workspace has to a customer or a stranger', async () => {
    for (const userId of ['customer', 'stranger']) {
      expect(await call(without(F.WEBHOOKS), WebhookController, 'create', { ...agent, user: { userId } })).toBe('AccessDeniedError');
    }
  });

  it('works with it, without a provider, and where it only reads or takes away', async () => {
    expect(await call(without(F.AI), WebhookController, 'create', agent)).toBe('handled');
    expect(await call(EVERY_FEATURE, WebhookController, 'create', agent)).toBe('handled');
    expect(await call(EVERY_FEATURE, ApiController, 'listTickets', key)).toBe('handled');
    expect(await call(without(F.WEBHOOKS), WebhookController, 'list', agent)).toBe('handled');
    expect(await call(without(F.WEBHOOKS), WebhookController, 'remove', agent)).toBe('handled');
  });

  it('costs no query without a provider', async () => {
    workspaces.findBySlug = jest.fn();
    await call(EVERY_FEATURE, WebhookController, 'create', agent);
    expect(workspaces.findBySlug).not.toHaveBeenCalled();
  });

  it('answers a 403 with the reason and the feature, and leaves no entry of a refused permission', () => {
    const recorder = { record: jest.fn() };
    const json = jest.fn();
    const response = { status: jest.fn(() => ({ json })) };
    new DomainExceptionFilter(recorder).catch(
      new WorkspaceFeatureUnavailableError({ code: 'X', message: 'Not here' }, F.API),
      { switchToHttp: () => ({ getResponse: () => response, getRequest: () => ({}) }) } as any,
    );
    expect(response.status).toHaveBeenCalledWith(403);
    expect(json).toHaveBeenCalledWith({ statusCode: 403, message: 'Not here', errorCode: 'X', feature: 'api' });
    expect(recorder.record).not.toHaveBeenCalled();
    expect(new WorkspaceFeatureUnavailableError({ code: 'X', message: '' }, F.API)).not.toBeInstanceOf(AccessDeniedError);
  });
});

describe('The custom domain of a workspace that no longer has one', () => {
  let provider: FakeWorkspaceFeatures;
  let features: WorkspaceFeatureAccess;
  let workspaces: MockWorkspaceRepository;
  let resolver: WorkspaceFrontendResolver;
  let internal: DomainCheckController;

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
    provider = new FakeWorkspaceFeatures();
    features = featureAccess(provider);
    workspaces = new MockWorkspaceRepository();
    workspaces.seed(workspace());
    resolver = new WorkspaceFrontendResolver(workspaces as any, { get: () => INSTALLATION } as any, features);
    internal = new DomainCheckController(workspaces as any, { getPresignedUrl: async (key: string) => `signed:${key}` } as any, features, resolver);
  });
  afterEach(() => jest.useRealTimers());

  const audience = () => new ResolveHandoffAudience(workspaces, INSTALLATION, features).execute('https://help.acme.com');

  it('redirects for 90 days and then is nobody\'s; new links and sessions leave it at once; it all comes back', async () => {
    expect((await internal.resolveDomain('help.acme.com')).workspaces[0]).toMatchObject({ slug: 'acme', palette: 'purple' });
    expect(await resolver.resolve('ws-1')).toBe('https://help.acme.com');
    expect(await audience()).toMatchObject({ kind: 'custom-domain' });

    provider.missing = [F.CUSTOM_DOMAIN];
    expect(await internal.resolveDomain('HELP.acme.com')).toEqual({ workspaces: [], movedTo: { origin: INSTALLATION, slug: 'acme' } });
    expect(await internal.checkDomain('help.acme.com')).toEqual({ ok: true });
    expect(await resolver.resolve('ws-1')).toBe(INSTALLATION);
    expect(await resolver.pageUrl('ws-1', '/dashboard/workspaces/acme/tickets/1')).toBe(`${INSTALLATION}/dashboard/workspaces/acme/tickets/1`);
    expect(await audience()).toBeNull();

    jest.setSystemTime(later(89.9));
    expect(await internal.resolveDomain('help.acme.com')).toHaveProperty('movedTo');
    jest.setSystemTime(later(90));
    await expect(internal.resolveDomain('help.acme.com')).rejects.toThrow(NotFoundException);
    await expect(internal.checkDomain('help.acme.com')).rejects.toThrow(NotFoundException);

    provider.missing = [];
    expect((await internal.resolveDomain('help.acme.com')).workspaces).toHaveLength(1);
    expect(await resolver.resolve('ws-1')).toBe('https://help.acme.com');

    // Going down again later starts its own 90 days
    provider.missing = [F.CUSTOM_DOMAIN];
    expect(await internal.resolveDomain('help.acme.com')).toHaveProperty('movedTo');
  });

  it('counts from the change, though nobody visits it, and keeps checking its DNS without writing to anyone', async () => {
    const events = new FakeEventPublisher();
    const audit = new MockAuditLogRepository();
    // Without a target there is nothing to check against: only the redirects follow
    const scheduler = new CustomDomainCheckScheduler(workspaces as any, new FakeIdGenerator() as any, audit as any, events as any, { get: () => undefined } as any, features);
    provider.missing = [F.CUSTOM_DOMAIN];
    await scheduler.followFeatures();
    expect(await features.stateOf(workspace(), later(1))).toEqual({ kind: 'redirects', until: later(90) });
    expect(events.events).toEqual([]);
  });

  it('never existed for a domain that was not verified', async () => {
    const claimed = workspace();
    claimed.customDomainVerified = false;
    provider.missing = [F.CUSTOM_DOMAIN];
    expect(await features.stateOf(claimed)).toEqual({ kind: 'off' });
  });
});

describe('What a workspace is shown as', () => {
  it('takes the default colours and keeps its own, its name and its logo', async () => {
    const workspaces = new MockWorkspaceRepository();
    workspaces.seed(workspace());
    const members = new MockWorkspaceMemberRepository();
    members.seed(new WorkspaceMember({ id: 'm1', workspaceId: 'ws-1', userId: 'agent', role: WorkspaceRole.AGENT }));
    const get = (features?: WorkspaceFeatureAccess) => new GetWorkspaceQuery(
      workspaces, new EnsureWorkspacePermission(members), undefined, undefined, undefined, undefined, undefined, features,
    ).execute({ slug: 'acme', userId: 'agent', isSystemAdmin: false });
    const list = (features: WorkspaceFeatureAccess) => new ListWorkspacesQuery(members, workspaces, features).execute({ userId: 'agent' });

    expect(await get(without(F.BRAND_COLORS, F.CUSTOM_DOMAIN))).toMatchObject({
      palette: null, savedPalette: 'purple', appName: 'Acme Help', logo: 'logo.png', customDomain: 'help.acme.com',
      unavailableFeatures: ['custom-domain', 'brand-colors'], customDomainRedirectsUntil: expect.any(String),
    });
    expect((await list(without(F.BRAND_COLORS)))[0].palette).toBeNull();
    for (const features of [undefined, EVERY_FEATURE, without()]) {
      expect(await get(features)).toMatchObject({ palette: 'purple', savedPalette: 'purple', unavailableFeatures: [], customDomainRedirectsUntil: null });
    }
    expect((await list(EVERY_FEATURE))[0].palette).toBe('purple');
  });
});

describe('Emails to customers', () => {
  const own = (mailboxId: string | null, subject: string) => new EmailTemplate({
    id: subject, workspaceId: 'ws-1', mailboxId, kind: TicketCustomerNotice.REPLY, lang: 'en', subject, title: 'T', body: 'B',
  } as any);
  const written = [own(null, 'Of the workspace'), own('mb-1', 'Of the mailbox')];
  const text = (features: WorkspaceFeatureAccess, mailboxId: string | null) => new CustomerEmailTextService(
    { findFor: async (_ws: string, mailbox: string | null) => written.filter((t) => t.mailboxId === mailbox) } as any,
    { find: async () => ({ mailboxesWithOwnTemplates: ['mb-1'], phone: '+44 20 7946 0000', website: null, hours: {} }) } as any,
    features,
  ).forEmail({ workspaceId: 'ws-1', mailboxId, kind: TicketCustomerNotice.REPLY, lang: 'en', values: {} as any });

  it('use the app\'s wording without templates, of the workspace and of the mailbox, and their own with them; the footer always', async () => {
    for (const mailboxId of [null, 'mb-1']) {
      const { custom, footerExtra } = await text(without(F.EMAIL_TEMPLATES), mailboxId);
      expect(custom).toBeNull();
      expect(footerExtra.join()).toContain('+44 20 7946 0000');
      expect(footerExtra).toEqual((await text(EVERY_FEATURE, mailboxId)).footerExtra);
    }
    expect((await text(EVERY_FEATURE, null)).custom?.subject).toBe('Of the workspace');
    const back = await text(without(), 'mb-1');
    expect(back.custom?.subject).toBe('Of the mailbox');
  });
});

describe('SLA', () => {
  it('is not measured without it, and when it is back its time off is taken from the clocks before measuring', async () => {
    const provider = new FakeWorkspaceFeatures([F.SLA]);
    const pauses = new MockWorkspaceFeaturePauseRepository();
    const updates: string[] = [];
    let takenOffWhenMeasured: number | null = null;
    const dataSource = {
      query: async (sql: string) => {
        if (sql.startsWith('SELECT')) return [{ id: 'ws-1', slaPolicy: { firstResponse: { high: 4 }, resolution: {} } }];
        updates.push(sql);
        takenOffWhenMeasured ??= pauses.takenOffClocks.length;
        return [[], 0];
      },
    };
    const checker = new SlaBreachCheckerService(dataSource as any, new FakeIdGenerator() as any, new MockAuditLogRepository() as any, new FakeEventPublisher() as any, featureAccess(provider, pauses));

    await checker.check();
    await checker.check();
    expect(updates).toEqual([]);
    expect(pauses.pauses).toHaveLength(1);

    provider.missing = [];
    await checker.followFeatures();
    expect(takenOffWhenMeasured).toBe(1);
    expect(updates).toHaveLength(1);
    expect(pauses.pauses[0].endedAt).not.toBeNull();
    await checker.check();
    expect(pauses.takenOffClocks).toHaveLength(1);
  });
});

describe('Webhooks', () => {
  it('are neither sent nor kept for later without them, and go out again from the next event', async () => {
    const provider = new FakeWorkspaceFeatures([F.WEBHOOKS]);
    const sent: string[] = [];
    const hook = { getId: () => 'wh', url: 'https://hooks.example.com', secret: 's' };
    const service = new WebhookDeliveryService({ findActiveByWorkspaceAndEvent: async () => [hook] } as any, {} as any, { findById: async () => ({}) } as any, featureAccess(provider));
    (service as any).sendWebhook = async (_url: string, _secret: string, event: string, data: any) => { sent.push(`${event}:${data.ticketId}`); };
    await service.onTicketCreated({ workspaceId: 'ws-1', ticketId: 't-1' });
    provider.missing = [];
    await service.onTicketCreated({ workspaceId: 'ws-1', ticketId: 't-2' });
    expect(sent).toEqual(['ticket.created:t-2']);
  });
});

describe('Custom fields', () => {
  const required = new CustomFieldDefinition({ id: 'level', workspaceId: 'ws-1', name: 'Level', type: CustomFieldType.NUMBER, options: null, position: 0, required: true });
  const definitions = { findByWorkspaceId: async () => [required] } as any;

  it('block no new ticket without them, whatever was sent, and cannot be changed', async () => {
    const validate = new ValidateCustomFieldValues(definitions, without(F.CUSTOM_FIELDS));
    expect(await validate.execute({ workspaceId: 'ws-1', isCreate: true })).toEqual({});
    expect(await validate.execute({ workspaceId: 'ws-1', isCreate: true, customFields: { level: 'not a number' } })).toEqual({});
    await expect(validate.execute({ workspaceId: 'ws-1', isCreate: false, customFields: { level: 2 } })).rejects.toBeInstanceOf(WorkspaceFeatureUnavailableError);
    expect(await validate.execute({ workspaceId: 'ws-1', isCreate: false, customFields: {} })).toEqual({});
  });

  it('are asked for and changed with them', async () => {
    for (const features of [EVERY_FEATURE, without()]) {
      const validate = new ValidateCustomFieldValues(definitions, features);
      await expect(validate.execute({ workspaceId: 'ws-1', isCreate: true })).rejects.toThrow('required');
      expect(await validate.execute({ workspaceId: 'ws-1', isCreate: false, customFields: { level: 2 } })).toEqual({ level: 2 });
    }
  });

  it('are not set by an email rule, which does the rest and says what it left out', async () => {
    const projects = new MockProjectRepository();
    await projects.create({ getId: () => 'p1', workspaceId: 'ws-1' } as any);
    const before = (features: WorkspaceFeatureAccess) => new ApplyEmailRuleEffects(
      new FakeIdGenerator(), new MockWorkspaceMemberRepository(), departmentAgentsOf(new MockDepartmentMemberRepository()), definitions, projects,
      new MockTicketParticipantRepository(), { send: async () => ({ inApp: [], email: [], matrix: [] }) }, features,
    ).before({ action: 'proceed', appliedRules: [{ id: 'r', name: 'R' }], projectId: 'p1', customFields: { level: '3' } }, 'ws-1', { getId: () => 'sender' } as any);

    const without_ = await before(without(F.CUSTOM_FIELDS));
    expect(without_.ticket).toMatchObject({ projectId: 'p1', customFields: {} });
    expect(without_.effects).toEqual({ skippedActions: ['set-custom-field'] });
    const with_ = await before(EVERY_FEATURE);
    expect(with_.ticket.customFields).toEqual({ level: 3 });
    expect(with_.effects).toEqual({});
  });
});
