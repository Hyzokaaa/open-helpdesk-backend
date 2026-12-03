import { GetTicketQuery } from '../../../../src/ticket/application/queries/get-ticket.query';
import { customerNoticesForViewer } from '../../../../src/ticket/domain/customer-notices';
import { TicketCustomerNotice as Notice } from '../../../../src/ticket/domain/enums/ticket-customer-notice.enum';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { TicketWorld, WS_A, makeTicket } from './ticket-security-fixtures';

const SET_BY = { by: 'rule' as const, label: 'Abusers: never write back', id: 'rule-1', at: '2026-11-28T10:00:00.000Z' };

// Who muted the customer's emails (a rule's name, an agent, a mailbox) is the team's business
describe('Customer emails of a ticket: who sees who decided them', () => {
  let world: TicketWorld;

  beforeEach(async () => {
    world = new TicketWorld();
    world.member('customer', WorkspaceRole.USER);
    for (const role of [WorkspaceRole.AGENT, WorkspaceRole.SUPERVISOR, WorkspaceRole.ADMIN]) world.member(role, role);
    const ticket = makeTicket({ reporterId: 'customer', assigneeId: WorkspaceRole.AGENT });
    ticket.customerNotices = { muted: [Notice.REPLY], setBy: SET_BY };
    await world.tickets.create(ticket);
  });

  const get = (userId: string, isSystemAdmin = false) =>
    new GetTicketQuery(world.tickets, world.ensureTicketAccess()).execute({ ticketId: 'ticket-a', workspaceId: WS_A, userId, isSystemAdmin });

  it('gives the customer what is muted, never who muted it', async () => {
    const ticket = await get('customer');
    expect(ticket.customerNotices).toEqual({ muted: [Notice.REPLY] });
    expect(JSON.stringify(ticket)).not.toContain('Abusers');
  });

  it.each([WorkspaceRole.AGENT, WorkspaceRole.SUPERVISOR, WorkspaceRole.ADMIN])('gives the %s who muted it', async (role) => {
    expect((await get(role)).customerNotices).toEqual({ muted: [Notice.REPLY], setBy: SET_BY });
  });

  it('gives an installation admin who muted it', async () => {
    expect((await get('root', true)).customerNotices).toEqual({ muted: [Notice.REPLY], setBy: SET_BY });
  });

  it('strips only setBy', () => {
    expect(customerNoticesForViewer({ muted: 'all', setBy: SET_BY }, false)).toEqual({ muted: 'all' });
    expect(customerNoticesForViewer({ muted: 'all', setBy: SET_BY }, true)).toEqual({ muted: 'all', setBy: SET_BY });
    expect(customerNoticesForViewer({ muted: [] }, false)).toEqual({ muted: [] });
  });
});
