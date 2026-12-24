import { EVERY_FEATURE } from '../../helpers/workspace-features';
import { createHmac } from 'crypto';
import { WebhookDeliveryService } from '../../../src/webhook/infrastructure/nest/services/webhook-delivery.service';
import { Webhook } from '../../../src/webhook/domain/entities/webhook';
import {
  WEBHOOK_EVENT_HEADER,
  WEBHOOK_SIGNATURE_HEADER,
  WEBHOOK_TIMEOUT_MS,
  buildWebhookDeliveryExtension,
} from '../../../src/api/infrastructure/nest/openapi/api-docs.webhooks';

/** Checks the delivery facts the API document states against what the real service sends. */
describe('WebhookDeliveryService', () => {
  const SECRET = 's3cret';
  let webhooks: Webhook[];
  let calls: Array<{ url: string; init: RequestInit }>;
  let fetchImpl: (url: string, init: RequestInit) => Promise<Response>;
  const realFetch = global.fetch;

  const repository = {
    findActiveByWorkspaceAndEvent: async (workspaceId: string, event: string) =>
      webhooks.filter((h) => h.workspaceId === workspaceId && h.isActive && h.events.includes(event)),
  };
  // The workspace statuses: "st-2" is one the workspace named
  const statuses = { findById: async (id: string) => (id === 'st-2' ? { name: 'Awaiting approval', behaviour: 'waiting' } : null) };
  const service = () => new WebhookDeliveryService(repository as any, statuses as any, { findById: async (id: string) => ({ getId: () => id }) } as any, EVERY_FEATURE);
  const hook = (events: string[], overrides: Partial<{ id: string; isActive: boolean; workspaceId: string }> = {}) =>
    new Webhook({ id: overrides.id ?? 'wh-1', workspaceId: overrides.workspaceId ?? 'ws-1', url: 'https://hooks.example.com/in', events, secret: SECRET, isActive: overrides.isActive ?? true, createdAt: null });
  const flush = () => new Promise((resolve) => setImmediate(resolve));

  beforeEach(() => {
    calls = [];
    webhooks = [];
    fetchImpl = async () => new Response(null, { status: 204 });
    global.fetch = ((url: string, init: RequestInit) => {
      calls.push({ url, init });
      return fetchImpl(url, init);
    }) as typeof fetch;
  });

  afterEach(() => {
    global.fetch = realFetch;
    jest.useRealTimers();
  });

  it('posts nothing for a suspended workspace (not found as live)', async () => {
    webhooks = [hook(['ticket.created'])];
    const suspended = new WebhookDeliveryService(repository as any, statuses as any, { findById: async () => null } as any, EVERY_FEATURE);
    await suspended.onTicketCreated({ workspaceId: 'ws-1', ticketId: 't-1' });
    await flush();

    expect(calls).toHaveLength(0);
  });

  it('keeps what only steers our own notices of a new ticket out of the payload', async () => {
    webhooks = [hook(['ticket.created'])];
    await service().onTicketCreated({ workspaceId: 'ws-1', ticketId: 't-1', assignedByDepartment: true, departmentSkipped: [], toldByRule: { inApp: ['u'], email: [], matrix: [] }, oldMail: true });
    await flush();

    expect(JSON.parse(String(calls[0].init.body)).data).toEqual({ workspaceId: 'ws-1', ticketId: 't-1' });
  });

  it('posts the { event, data, timestamp } envelope signed with HMAC-SHA256 of the raw body, as documented', async () => {
    webhooks = [hook(['ticket.created'])];
    const data = { workspaceId: 'ws-1', ticketId: 't-1' };
    await service().onTicketCreated(data);
    await flush();

    expect(calls).toHaveLength(1);
    const { url, init } = calls[0];
    expect(url).toBe('https://hooks.example.com/in');
    expect(init.method).toBe(buildWebhookDeliveryExtension().method);
    const body = init.body as string;
    const parsed = JSON.parse(body);
    expect(Object.keys(parsed)).toEqual(['event', 'data', 'timestamp']);
    expect(parsed).toMatchObject({ event: 'ticket.created', data });
    expect(new Date(parsed.timestamp).toISOString()).toBe(parsed.timestamp);

    const headers = init.headers as Record<string, string>;
    expect(Object.keys(headers).sort()).toEqual(
      (buildWebhookDeliveryExtension().headers as Array<{ name: string }>).map((h) => h.name).sort(),
    );
    expect(headers[WEBHOOK_EVENT_HEADER]).toBe('ticket.created');
    expect(headers[WEBHOOK_SIGNATURE_HEADER]).toBe(createHmac('sha256', SECRET).update(body).digest('hex'));
    expect(headers['Content-Type']).toBe('application/json');
  });

  it.each([
    ['onTicketCreated', 'ticket.created'],
    ['onTicketUpdated', 'ticket.updated'],
    ['onTicketStatusChanged', 'ticket.statusChanged'],
    ['onTicketAssigned', 'ticket.assigned'],
    ['onTicketDeleted', 'ticket.deleted'],
    ['onCommentCreated', 'comment.created'],
  ] as const)('%s delivers %s to the webhooks subscribed to it only', async (handler, event) => {
    webhooks = [hook([event], { id: 'a' }), hook(['other.event'], { id: 'b' }), hook([event], { id: 'c', isActive: false }), hook([event], { id: 'd', workspaceId: 'ws-2' })];
    await (service() as any)[handler]({ workspaceId: 'ws-1', ticketId: 't-1', oldStatus: 'open', newStatus: 'pending' });
    await flush();

    expect(calls).toHaveLength(1);
    expect((calls[0].init.headers as Record<string, string>)[WEBHOOK_EVENT_HEADER]).toBe(event);
    expect(JSON.parse(calls[0].init.body as string)).toMatchObject({ event, data: { ticketId: 't-1' } });
  });

  it('never sends an internal note: an integration mirroring comments to customers would publish it', async () => {
    webhooks = [hook(['comment.created'])];
    await service().onCommentCreated({ workspaceId: 'ws-1', ticketId: 't-1', commentId: 'note', internal: true } as any);
    await service().onCommentCreated({ workspaceId: 'ws-1', ticketId: 't-1', commentId: 'reply' } as any);
    await flush();
    expect(calls.map((c) => JSON.parse(c.init.body as string).data.commentId)).toEqual(['reply']);
  });

  it('keeps the fields that only steer our own notices out of the payload', async () => {
    webhooks = [hook(['ticket.statusChanged', 'ticket.assigned'])];
    await service().onTicketStatusChanged({ workspaceId: 'ws-1', ticketId: 't-1', oldStatus: 'open', newStatus: 'pending', quiet: true, assigneeChange: { newAssigneeId: 'u' } } as any);
    await service().onTicketAssigned({ workspaceId: 'ws-1', ticketId: 't-1', statusChange: { oldStatus: 'open', newStatus: 'pending' }, followsStatusChange: true } as any);
    await flush();
    const [statusChanged, assigned] = calls.map((c) => JSON.parse(c.init.body as string).data);
    expect(statusChanged).not.toHaveProperty('quiet');
    expect(statusChanged).not.toHaveProperty('assigneeChange');
    expect(assigned).toEqual({ workspaceId: 'ws-1', ticketId: 't-1' });
  });

  it('tells the workspace statuses a ticket moved between, with their names as the API gives them', async () => {
    webhooks = [hook(['ticket.statusChanged', 'ticket.reopened'])];
    const move = { workspaceId: 'ws-1', ticketId: 't-1', oldStatus: 'in-progress', newStatus: 'waiting', oldStatusId: 'st-1', newStatusId: 'st-2' };
    await service().onTicketStatusChanged(move as any);
    await service().onTicketReopened({ ...move, oldStatus: 'resolved', newStatus: 'in-progress', oldStatusId: 'st-3', newStatusId: 'st-1' } as any);
    await flush();
    expect(JSON.parse(calls[0].init.body as string).data).toEqual({
      ...move, oldStatusName: 'In Progress', newStatusName: 'Awaiting approval',
    });
    expect(JSON.parse(calls[1].init.body as string).data).toMatchObject({ oldStatusName: 'Resolved', newStatusName: 'In Progress' });
  });

  it('names a status deleted along the change by the name the event brings', async () => {
    webhooks = [hook(['ticket.statusChanged'])];
    // "st-gone" was deleted, its tickets moved to "st-2": it can no longer be looked up
    const move = { workspaceId: 'ws-1', ticketId: 't-1', oldStatus: 'waiting', newStatus: 'waiting', oldStatusId: 'st-gone', newStatusId: 'st-2' };
    await service().onTicketStatusChanged({ ...move, quiet: true, formerStatusName: 'Pending vendor' } as any);
    await flush();
    expect(JSON.parse(calls[0].init.body as string).data).toEqual({
      ...move, oldStatusName: 'Pending vendor', newStatusName: 'Awaiting approval',
    });
  });

  describe('when workspaces may not reach the private network (ALLOW_PRIVATE_NETWORK_URLS=false)', () => {
    const at = (url: string) => new Webhook({ id: 'wh-1', workspaceId: 'ws-1', url, events: ['ticket.created'], secret: SECRET, isActive: true, createdAt: null });
    beforeEach(() => { process.env.ALLOW_PRIVATE_NETWORK_URLS = 'false'; });
    afterEach(() => { delete process.env.ALLOW_PRIVATE_NETWORK_URLS; });

    it('does not call a private address, checked again at every delivery', async () => {
      webhooks = [at('http://127.0.0.1:5432/hook'), at('http://169.254.169.254/latest/meta-data')];
      const instance = service();
      const warn = jest.spyOn((instance as any).logger, 'warn').mockImplementation(() => undefined);
      await instance.onTicketCreated({ workspaceId: 'ws-1' });
      await flush();
      expect(calls).toHaveLength(0);
      expect(warn).toHaveBeenCalledTimes(2);
      expect(String(warn.mock.calls[1][0])).toContain('169.254.169.254');
      expect(String(warn.mock.calls[1][0])).not.toContain('meta-data');
    });

    it('sends the same signed envelope through the request that checks the address when connecting', async () => {
      webhooks = [at('https://hooks.example.com/in/secret-path')];
      const instance = service();
      const sent: Array<{ url: string; options: any }> = [];
      (instance as any).publicRequest = async (url: string, options: any) => { sent.push({ url, options }); return { status: 302, headers: {}, body: Buffer.alloc(0) }; };
      const warn = jest.spyOn((instance as any).logger, 'warn').mockImplementation(() => undefined);
      await instance.onTicketCreated({ workspaceId: 'ws-1', ticketId: 't-1' });
      await flush();

      expect(calls).toHaveLength(0);
      expect(sent).toHaveLength(1);
      const { options } = sent[0];
      expect(options.method).toBe('POST');
      expect(options.headers[WEBHOOK_SIGNATURE_HEADER]).toBe(createHmac('sha256', SECRET).update(options.body).digest('hex'));
      expect(JSON.parse(options.body)).toMatchObject({ event: 'ticket.created', data: { ticketId: 't-1' } });
      // A redirect is not followed, and the log keeps only the host
      expect(String(warn.mock.calls[0][0])).toContain('redirect');
      expect(String(warn.mock.calls[0][0])).not.toContain('secret-path');
    });
  });

  it('makes a single attempt: a failed delivery is not retried', async () => {
    webhooks = [hook(['ticket.created'])];
    fetchImpl = async () => new Response(null, { status: 500 });
    await service().onTicketCreated({ workspaceId: 'ws-1' });
    await flush();
    fetchImpl = async () => { throw new Error('ECONNREFUSED'); };
    await service().onTicketCreated({ workspaceId: 'ws-1' });
    await flush();

    expect(calls).toHaveLength(2);
    expect(buildWebhookDeliveryExtension()).toMatchObject({ attempts: 1, retries: 0 });
  });

  it('aborts the request after the documented timeout', async () => {
    jest.useFakeTimers();
    webhooks = [hook(['ticket.created'])];
    fetchImpl = () => new Promise<Response>(() => undefined);
    await service().onTicketCreated({ workspaceId: 'ws-1' });

    const signal = calls[0].init.signal as AbortSignal;
    jest.advanceTimersByTime(WEBHOOK_TIMEOUT_MS - 1);
    expect(signal.aborted).toBe(false);
    jest.advanceTimersByTime(1);
    expect(signal.aborted).toBe(true);
    expect(buildWebhookDeliveryExtension().timeoutMs).toBe(WEBHOOK_TIMEOUT_MS);
  });
});
