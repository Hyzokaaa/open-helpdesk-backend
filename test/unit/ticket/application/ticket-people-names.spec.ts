import { GetTicketQuery } from '../../../../src/ticket/application/queries/get-ticket.query';
import { ListTicketCommentsQuery } from '../../../../src/comment/application/queries/list-ticket-comments.query';
import { Comment } from '../../../../src/comment/domain/entities/comment';
import { SummarizeUsers } from '../../../../src/user/domain/services/user-summarize';
import { DescribeWorkspacePeople } from '../../../../src/workspace/domain/services/workspace-people-describe';
import { FakeS3Storage } from '../../../mocks/fake-s3-storage';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { MockCommentRepository } from '../../../mocks/mock-comment.repository';
import { TicketWorld, WS_A, makeTicket, makeUser } from './ticket-security-fixtures';
import { TicketParticipant } from '../../../../src/ticket/domain/entities/ticket-participant';
import { ParticipantRole } from '../../../../src/ticket/domain/enums/participant-role.enum';
import { Team } from '../../../../src/team/domain/entities/team';
import { MockTeamRepository } from '../../../mocks/mock-team.repository';

// A customer (USER role) cannot list the workspace members, so the ticket and its
// comments carry the names of the people involved — and nothing else about them.
describe('People named on a ticket', () => {
  let world: TicketWorld;
  let comments: MockCommentRepository;
  const customer = { userId: 'customer', workspaceId: WS_A, isSystemAdmin: false };

  beforeEach(async () => {
    world = new TicketWorld();
    comments = new MockCommentRepository();
    world.member('customer', WorkspaceRole.USER);
    world.member('agent', WorkspaceRole.AGENT);
    world.users.seed(makeUser('left-the-workspace'));
    await world.tickets.create(makeTicket({ reporterId: 'customer', assigneeId: 'agent' }));
    await comments.create(new Comment({ id: 'c-1', content: 'hi', ticketId: 'ticket-a', authorId: 'agent' }));
    await comments.create(new Comment({ id: 'c-2', content: 'old', ticketId: 'ticket-a', authorId: 'left-the-workspace' }));
    await comments.create(new Comment({ id: 'c-3', content: 'ghost', ticketId: 'ticket-a', authorId: 'deleted-user' }));
    world.members.setPerson('agent', { firstName: 'Ana', lastName: 'Agent', email: 'ana@team.test', avatarKey: 'users/ana.png' });
    world.members.setPerson('customer', { firstName: 'Carla', lastName: 'Customer', email: 'carla@customer.test' });
  });

  const describePeople = () => new DescribeWorkspacePeople(world.members, new FakeS3Storage());
  const agent = { userId: 'agent', workspaceId: WS_A, isSystemAdmin: false };

  it("gives the team the ticket's people with role, photo and email", async () => {
    const query = new GetTicketQuery(world.tickets, world.ensureTicketAccess(), new SummarizeUsers(world.users), undefined, undefined, undefined, undefined, describePeople());
    const ticket = await query.execute({ ticketId: 'ticket-a', ...agent });
    expect(ticket.people).toEqual({
      agent: { userId: 'agent', firstName: 'Ana', lastName: 'Agent', email: 'ana@team.test', role: 'agent', avatarUrl: 'https://fake-s3.com/users/ana.png', organizationName: null },
      customer: { userId: 'customer', firstName: 'Carla', lastName: 'Customer', email: 'carla@customer.test', role: 'user', avatarUrl: null, organizationName: null },
    });
  });

  it("gives a customer the ticket's people without any email", async () => {
    const query = new GetTicketQuery(world.tickets, world.ensureTicketAccess(), new SummarizeUsers(world.users), undefined, undefined, undefined, undefined, describePeople());
    const ticket = await query.execute({ ticketId: 'ticket-a', ...customer });
    expect(Object.keys(ticket.people ?? {}).sort()).toEqual(['agent', 'customer']);
    expect(Object.values(ticket.people ?? {}).map((p) => p.email)).toEqual([null, null]);
    expect(JSON.stringify(ticket)).not.toMatch(/@(team|customer).test/);
  });

  it('gives the comments the authors and the mentioned who are still in the workspace; a customer gets no email', async () => {
    await comments.create(new Comment({ id: 'c-4', content: 'hey @[Carla](customer)', ticketId: 'ticket-a', authorId: 'agent', mentionedUserIds: ['customer'] } as any));
    const query = new ListTicketCommentsQuery(comments, world.ensureTicketAccess(), new SummarizeUsers(world.users), undefined, describePeople());
    const forTeam = await query.execute({ ticketId: 'ticket-a', ...agent, page: 1, limit: 20 });
    expect(Object.keys(forTeam.people ?? {}).sort()).toEqual(['agent', 'customer']);
    expect(forTeam.people?.customer.email).toBe('carla@customer.test');
    const forCustomer = await query.execute({ ticketId: 'ticket-a', ...customer, page: 1, limit: 20 });
    expect(Object.values(forCustomer.people ?? {}).map((p) => p.email)).toEqual([null, null]);
    expect(JSON.stringify(forCustomer)).not.toMatch(/@(team|customer).test/);
  });

  it('names the reporter and the assignee of the ticket for its customer', async () => {
    const query = new GetTicketQuery(world.tickets, world.ensureTicketAccess(), new SummarizeUsers(world.users));
    const ticket = await query.execute({ ticketId: 'ticket-a', ...customer });

    expect(ticket.reporter).toEqual({ id: 'customer', firstName: 'customer', lastName: 'Test' });
    expect(ticket.assignees).toEqual([{ type: 'agent', id: 'agent', firstName: 'agent', lastName: 'Test' }]);
    expect(ticket.registeredBy).toBeNull();
    expect(ticket.resolvedBy).toBeNull();
    expect(ticket.reporterId).toBe('customer');
    expect(JSON.stringify(ticket)).not.toContain('@example.com');
  });

  it('names the teams it is assigned to for all the staff, also an agent who only follows it, and never for its customer', async () => {
    world.member('follower', WorkspaceRole.AGENT);
    const teams = new MockTeamRepository();
    await teams.create(new Team({ id: 'l2', name: 'Level 2', description: null, workspaceId: WS_A }));
    const ticket = (await world.tickets.findById('ticket-a'))!;
    ticket.assignees = [{ type: 'team', id: 'l2' }];
    await world.tickets.update(ticket);
    await world.participants.add(new TicketParticipant({ id: 'p-1', ticketId: 'ticket-a', userId: 'follower', role: ParticipantRole.FOLLOWER }));
    const query = new GetTicketQuery(world.tickets, world.ensureTicketAccess(), new SummarizeUsers(world.users), undefined, undefined, undefined, undefined, undefined, teams);

    const forFollower = await query.execute({ ticketId: 'ticket-a', userId: 'follower', workspaceId: WS_A, isSystemAdmin: false });
    expect(forFollower.viewerIsTeam).toBe(false);
    expect(forFollower.assignees).toEqual([{ type: 'team', id: 'l2', name: 'Level 2' }]);
    expect((await query.execute({ ticketId: 'ticket-a', ...customer })).assignees).toEqual([]);
  });

  it('names every comment author, including people no longer in the workspace', async () => {
    const query = new ListTicketCommentsQuery(comments, world.ensureTicketAccess(), new SummarizeUsers(world.users));
    const page = await query.execute({ ticketId: 'ticket-a', ...customer, page: 1, limit: 20 });
    const authors = Object.fromEntries(page.items.map((c) => [c.id, c.author]));

    expect(authors['c-1']).toEqual({ id: 'agent', firstName: 'agent', lastName: 'Test' });
    expect(authors['c-2']).toEqual({ id: 'left-the-workspace', firstName: 'left-the-workspace', lastName: 'Test' });
    expect(authors['c-3']).toBeNull();
    expect(JSON.stringify(page)).not.toContain('@example.com');
  });

  it('keeps the previous response shape when no name lookup is wired', async () => {
    const ticket = await new GetTicketQuery(world.tickets, world.ensureTicketAccess()).execute({ ticketId: 'ticket-a', ...customer });
    expect(ticket).not.toHaveProperty('reporter');
  });
});
