import { DomainValidationError, EntityNotFoundError } from '../../../../src/shared/domain/errors';
import { TicketCustomerNotice as Notice } from '../../../../src/ticket/domain/enums/ticket-customer-notice.enum';
import { cleanCustomerNotices, isCustomerNoticeMuted, parseMutedNotices } from '../../../../src/ticket/domain/customer-notices';
import { ResolveTicketCustomerNotices } from '../../../../src/ticket/domain/services/ticket-customer-notices-resolve';
import { SetTicketCustomerNotices } from '../../../../src/ticket/domain/services/ticket-set-customer-notices';
import { MockTicketRepository } from '../../../mocks/mock-ticket.repository';
import { makeTicket, TicketWorld, WS_A } from '../application/ticket-security-fixtures';
import { SetTicketCustomerNoticesCommand } from '../../../../src/ticket/application/commands/set-ticket-customer-notices.command';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { AuditAction } from '../../../../src/audit-log/domain/enums/audit-action.enum';
import { TicketStatus } from '../../../../src/ticket/domain/enums/ticket-status.enum';

const NOW = new Date('2026-11-28T10:15:00.000Z');

describe('Customer emails of a ticket (CustomerNotices)', () => {
  it('mutes every kind with "all", also one with no kind given', () => {
    for (const kind of Object.values(Notice)) expect(isCustomerNoticeMuted({ muted: 'all' }, kind)).toBe(true);
    expect(isCustomerNoticeMuted({ muted: 'all' })).toBe(true);
  });

  it('mutes only the kinds listed, and nothing without a kind', () => {
    const notices = { muted: [Notice.RECEIVED] };
    expect(isCustomerNoticeMuted(notices, Notice.RECEIVED)).toBe(true);
    expect(isCustomerNoticeMuted(notices, Notice.REPLY)).toBe(false);
    expect(isCustomerNoticeMuted(notices)).toBe(false);
    expect(isCustomerNoticeMuted(null, Notice.REPLY)).toBe(false);
  });

  it('takes "all" or known kinds, each once and in order, and refuses anything else', () => {
    expect(parseMutedNotices('all')).toBe('all');
    expect(parseMutedNotices(['reply', 'received', 'reply'])).toEqual([Notice.RECEIVED, Notice.REPLY]);
    expect(parseMutedNotices([])).toEqual([]);
    expect(() => parseMutedNotices(['marketing'])).toThrow(DomainValidationError);
    expect(() => parseMutedNotices('none')).toThrow(DomainValidationError);
    expect(() => parseMutedNotices(undefined)).toThrow(DomainValidationError);
  });

  it('reads whatever was stored without failing: unknown kinds dropped, a broken value as everything on', () => {
    expect(cleanCustomerNotices({ muted: ['reopened', 'gone', 'reopened'] })).toEqual({ muted: [Notice.REOPENED] });
    expect(cleanCustomerNotices(null)).toEqual({ muted: [] });
    expect(cleanCustomerNotices('all')).toEqual({ muted: [] });
    expect(cleanCustomerNotices({ muted: 'all', setBy: { by: 'robot' } })).toEqual({ muted: 'all' });
    expect(cleanCustomerNotices({ muted: 'all', setBy: { by: 'rule', label: 'Abuse', id: 'r', at: NOW.toISOString() } }))
      .toEqual({ muted: 'all', setBy: { by: 'rule', label: 'Abuse', id: 'r', at: NOW.toISOString() } });
  });
});

describe('ResolveTicketCustomerNotices: the copy a new ticket is born with', () => {
  const resolve = new ResolveTicketCustomerNotices();
  const mailbox = { id: 'mb-abuse', address: 'abuse@acme.example', customerNotices: { muted: [Notice.RECEIVED, Notice.SATISFACTION_SURVEY] } };

  it('copies the mailbox choice and says it came from the mailbox', () => {
    expect(resolve.execute({ mailbox, now: NOW })).toEqual({
      muted: [Notice.RECEIVED, Notice.SATISFACTION_SURVEY],
      setBy: { by: 'mailbox', label: 'abuse@acme.example', id: 'mb-abuse', at: NOW.toISOString() },
    });
  });

  it('copies a list, never shares it: changing the mailbox later leaves the ticket as it was', () => {
    const template = { ...mailbox, customerNotices: { muted: [Notice.REPLY] } };
    const copy = resolve.execute({ mailbox: template, now: NOW });
    (template.customerNotices.muted as Notice[]).push(Notice.RECEIVED);
    expect(copy.muted).toEqual([Notice.REPLY]);
  });

  it('a "do not email" rule mutes everything, whatever the mailbox says', () => {
    expect(resolve.execute({ mailbox: { ...mailbox, customerNotices: { muted: [] } }, rule: { id: 'r-1', name: 'Robots' }, now: NOW })).toEqual({
      muted: 'all', setBy: { by: 'rule', label: 'Robots', id: 'r-1', at: NOW.toISOString() },
    });
  });

  it('mutes nothing for a mailbox with everything on, and for a ticket with no mailbox', () => {
    expect(resolve.execute({ mailbox: { ...mailbox, customerNotices: { muted: [] } }, now: NOW })).toEqual({ muted: [] });
    expect(resolve.execute({ mailbox: null, now: NOW })).toEqual({ muted: [] });
    expect(resolve.execute({})).toEqual({ muted: [] });
  });
});

describe('SetTicketCustomerNotices: an agent changes them on the ticket', () => {
  let tickets: MockTicketRepository;
  let service: SetTicketCustomerNotices;
  const by = { userId: 'agent-ana', name: 'Ana Agent' };

  beforeEach(async () => {
    tickets = new MockTicketRepository();
    service = new SetTicketCustomerNotices(tickets);
    const ticket = makeTicket({ id: 't-1' });
    ticket.customerNotices = { muted: 'all', setBy: { by: 'rule', label: 'Abuse', id: 'r', at: '2026-01-01T00:00:00.000Z' } };
    await tickets.create(ticket);
  });

  it('records the agent as who set it, and returns before and after', async () => {
    const { before, after } = await service.execute({ ticketId: 't-1', workspaceId: WS_A, muted: ['satisfaction-survey'], by, now: NOW });
    expect(before).toEqual({ muted: 'all', setBy: { by: 'rule', label: 'Abuse', id: 'r', at: '2026-01-01T00:00:00.000Z' } });
    expect(after).toEqual({ muted: [Notice.SATISFACTION_SURVEY], setBy: { by: 'agent', label: 'Ana Agent', id: 'agent-ana', at: NOW.toISOString() } });
    expect((await tickets.findById('t-1'))!.customerNotices).toEqual(after);
  });

  it('turning everything on still records the agent, so the mailbox never overrides it later', async () => {
    const { after } = await service.execute({ ticketId: 't-1', workspaceId: WS_A, muted: [], by, now: NOW });
    expect(after).toEqual({ muted: [], setBy: { by: 'agent', label: 'Ana Agent', id: 'agent-ana', at: NOW.toISOString() } });
  });

  it('refuses an unknown kind and changes nothing', async () => {
    await expect(service.execute({ ticketId: 't-1', workspaceId: WS_A, muted: ['newsletter'], by })).rejects.toThrow(DomainValidationError);
    expect((await tickets.findById('t-1'))!.customerNotices.muted).toBe('all');
  });

  it('does not find a ticket of another workspace', async () => {
    await expect(service.execute({ ticketId: 't-1', workspaceId: 'ws-other', muted: 'all', by })).rejects.toThrow(EntityNotFoundError);
  });
});

describe('SetTicketCustomerNoticesCommand: PUT /tickets/:id/customer-notices', () => {
  let w: TicketWorld;
  const command = () => new SetTicketCustomerNoticesCommand(
    new SetTicketCustomerNotices(w.tickets), w.tickets, w.ensureTicketAccess(), w.ensurePermission(), w.auditLog(), async () => 'Ana Agent',
  );

  beforeEach(async () => {
    w = new TicketWorld();
    w.member('agent-ana', WorkspaceRole.AGENT);
    w.member('contact', WorkspaceRole.USER);
    await w.tickets.create(makeTicket({ id: 't-1', assigneeId: 'agent-ana', reporterId: 'contact' }));
  });

  it('saves the change for whoever may edit the ticket and records before and after', async () => {
    const response = await command().execute({ ticketId: 't-1', workspaceId: WS_A, userId: 'agent-ana', isSystemAdmin: false, muted: 'all' });

    expect(response).toEqual({ id: 't-1', customerNotices: { muted: 'all', setBy: expect.objectContaining({ by: 'agent', label: 'Ana Agent', id: 'agent-ana' }) } });
    const [entry] = w.audit.entries;
    expect(entry.action).toBe(AuditAction.TICKET_CUSTOMER_NOTICES_CHANGED);
    expect(entry.entityType).toBe('ticket');
    expect(entry.metadata).toMatchObject({ before: { muted: [] }, after: { muted: 'all' } });
  });

  it('refuses the requester, who cannot edit the ticket', async () => {
    await expect(command().execute({ ticketId: 't-1', workspaceId: WS_A, userId: 'contact', isSystemAdmin: false, muted: [] })).rejects.toThrow();
    expect(w.audit.entries).toHaveLength(0);
    expect((await w.tickets.findById('t-1'))!.customerNotices).toEqual({ muted: [] });
  });
});

describe('SetTicketCustomerNoticesCommand: who may change them, and what is recorded', () => {
  let w: TicketWorld;
  const command = () => new SetTicketCustomerNoticesCommand(
    new SetTicketCustomerNotices(w.tickets), w.tickets, w.ensureTicketAccess(), w.ensurePermission(), w.auditLog(), async (id) => `Name of ${id}`,
  );
  const run = (userId: string, muted: unknown, ticketId = 't-1') =>
    command().execute({ ticketId, workspaceId: WS_A, userId, isSystemAdmin: false, muted });

  beforeEach(async () => {
    w = new TicketWorld();
    w.member('agent-ana', WorkspaceRole.AGENT);
    w.member('super-sam', WorkspaceRole.SUPERVISOR);
    w.member('contact', WorkspaceRole.USER);
    await w.tickets.create(makeTicket({ id: 't-1', assigneeId: 'agent-ana', reporterId: 'contact', status: TicketStatus.IN_PROGRESS }));
    await w.tickets.create(makeTicket({ id: 't-resolved', assigneeId: 'agent-ana', reporterId: 'contact', status: TicketStatus.RESOLVED }));
    await w.tickets.create(makeTicket({ id: 't-discarded', assigneeId: 'agent-ana', reporterId: 'contact', status: TicketStatus.DISCARDED }));
  });

  it('lets an agent (who may edit the description) change an open ticket', async () => {
    const response = await run('agent-ana', [Notice.REPLY]);
    expect(response.customerNotices.muted).toEqual([Notice.REPLY]);
  });

  it.each(['t-resolved', 't-discarded'])('refuses an agent on a closed ticket (%s): that needs the permission to edit closed tickets', async (ticketId) => {
    await expect(run('agent-ana', 'all', ticketId)).rejects.toThrow();
    expect((await w.tickets.findById(ticketId))!.customerNotices).toEqual({ muted: [] });
    expect(w.audit.entries).toHaveLength(0);
  });

  it.each(['t-resolved', 't-discarded'])('lets a supervisor change a closed ticket (%s)', async (ticketId) => {
    const response = await run('super-sam', 'all', ticketId);
    expect(response).toEqual({ id: ticketId, customerNotices: { muted: 'all', setBy: expect.objectContaining({ by: 'agent', id: 'super-sam', label: 'Name of super-sam' }) } });
  });

  it('refuses an unknown kind, saving and recording nothing', async () => {
    await expect(run('agent-ana', ['received', 'newsletter'])).rejects.toThrow(DomainValidationError);
    expect((await w.tickets.findById('t-1'))!.customerNotices).toEqual({ muted: [] });
    expect(w.audit.entries).toHaveLength(0);
  });

  it('does not reach a ticket of another workspace', async () => {
    await w.tickets.create(makeTicket({ id: 't-b', workspaceId: 'ws-b', assigneeId: 'agent-ana', reporterId: 'contact' }));
    await expect(command().execute({ ticketId: 't-b', workspaceId: WS_A, userId: 'agent-ana', isSystemAdmin: false, muted: 'all' })).rejects.toThrow();
    expect((await w.tickets.findById('t-b'))!.customerNotices).toEqual({ muted: [] });
  });

  it('records the agent as who set it even when everything is turned on, with the exact before and after', async () => {
    const ticket = (await w.tickets.findById('t-1'))!;
    const byRule = { muted: 'all' as const, setBy: { by: 'rule' as const, label: 'Robots', id: 'r-1', at: '2026-01-01T00:00:00.000Z' } };
    ticket.customerNotices = byRule;

    const response = await run('agent-ana', []);

    const after = { muted: [], setBy: { by: 'agent', label: 'Name of agent-ana', id: 'agent-ana', at: expect.any(String) } };
    expect(response.customerNotices).toEqual(after);
    expect((await w.tickets.findById('t-1'))!.customerNotices).toEqual(after);
    expect(w.audit.entries).toHaveLength(1);
    const [entry] = w.audit.entries;
    expect(entry.action).toBe(AuditAction.TICKET_CUSTOMER_NOTICES_CHANGED);
    expect(entry.entityId).toBe('t-1');
    expect(entry.userId).toBe('agent-ana');
    expect(entry.workspaceId).toBe(WS_A);
    expect(entry.metadata).toEqual({ ticketName: 'Printer on fire', before: byRule, after });
  });
});

describe('ResolveTicketCustomerNotices: the exact copy', () => {
  const resolve = new ResolveTicketCustomerNotices();
  const mailbox = (muted: Notice[] | 'all') => ({ id: 'mb-1', address: 'help@acme.example', customerNotices: { muted } });

  it('a rule silences a ticket that has no mailbox (portal, dashboard, API) too', () => {
    expect(resolve.execute({ mailbox: null, rule: { id: 'r-2', name: 'Abuse' }, now: NOW }))
      .toEqual({ muted: 'all', setBy: { by: 'rule', label: 'Abuse', id: 'r-2', at: NOW.toISOString() } });
  });

  it('a rule wins over a mailbox that already mutes everything', () => {
    expect(resolve.execute({ mailbox: mailbox('all'), rule: { id: 'r-2', name: 'Abuse' }, now: NOW })!.setBy!.by).toBe('rule');
  });

  it('a mailbox that mutes everything gives "all", set by the mailbox', () => {
    expect(resolve.execute({ mailbox: mailbox('all'), now: NOW }))
      .toEqual({ muted: 'all', setBy: { by: 'mailbox', label: 'help@acme.example', id: 'mb-1', at: NOW.toISOString() } });
  });

  it('a mailbox muting a single kind gives exactly that kind', () => {
    expect(resolve.execute({ mailbox: mailbox([Notice.STATUS_CHANGED]), now: NOW }))
      .toEqual({ muted: [Notice.STATUS_CHANGED], setBy: { by: 'mailbox', label: 'help@acme.example', id: 'mb-1', at: NOW.toISOString() } });
  });
});
