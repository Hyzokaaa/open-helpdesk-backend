import { FindSlaBreachRecipients } from '../../../../src/ticket/domain/services/ticket-sla-breach-recipients';
import { TicketTeamNotice } from '../../../../src/ticket/domain/enums/ticket-team-notice.enum';
import { TicketStatus } from '../../../../src/ticket/domain/enums/ticket-status.enum';
import { TicketSource } from '../../../../src/ticket/domain/enums/ticket-source.enum';
import { agentAssignee, teamAssignee } from '../../../../src/ticket/domain/ticket-assignees';
import { isRequesterOnly } from '../../../../src/ticket/domain/ticket-requester-side';
import { AssignTicket } from '../../../../src/ticket/domain/services/ticket-assign';
import { AssignTicketCommand } from '../../../../src/ticket/application/commands/assign-ticket.command';
import { EnsureTicketAssignee } from '../../../../src/ticket/domain/services/ticket-ensure-assignee';
import { EnsureTicketAssignees } from '../../../../src/ticket/domain/services/ticket-ensure-assignees';
import { ResolveAssigneePeople } from '../../../../src/ticket/domain/services/ticket-assignee-people-resolve';
import { ReleaseTeamTickets } from '../../../../src/ticket/domain/services/ticket-release-team';
import { RecordTicketReply } from '../../../../src/ticket/domain/services/ticket-record-reply';
import { IsWorkspaceTeamMember } from '../../../../src/workspace/domain/services/workspace-is-team-member';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { Team } from '../../../../src/team/domain/entities/team';
import { TeamMember } from '../../../../src/team/domain/entities/team-member';
import { AccessDeniedError, DomainValidationError } from '../../../../src/shared/domain/errors';
import { ChangeTicketStatus } from '../../../../src/ticket/domain/services/ticket-change-status';
import { ChangeTicketStatusCommand } from '../../../../src/ticket/application/commands/change-ticket-status.command';
import { MockTeamMemberRepository, MockTeamRepository } from '../../../mocks/mock-team.repository';
import { MockTicketTeamParticipantRepository } from '../../../mocks/mock-ticket-participant.repository';
import { TicketTeamParticipant } from '../../../../src/ticket/domain/entities/ticket-team-participant';
import { ParticipantRole } from '../../../../src/ticket/domain/enums/participant-role.enum';
import { FakeEventPublisher } from '../../../mocks/fake-event-publisher';
import { TicketWorld, WS_A, WS_B, makeTicket } from '../application/ticket-security-fixtures';

describe('Tickets assigned to teams', () => {
  let w: TicketWorld;
  let teams: MockTeamRepository;
  let teamMembers: MockTeamMemberRepository;

  beforeEach(async () => {
    w = new TicketWorld();
    teams = new MockTeamRepository();
    teamMembers = new MockTeamMemberRepository();
    w.member('admin-a', WorkspaceRole.ADMIN);
    w.member('ana', WorkspaceRole.AGENT);
    w.member('bob', WorkspaceRole.AGENT);
    w.member('carl', WorkspaceRole.AGENT);
    teams.teams.push(new Team({ id: 'l1', name: 'Level 1', description: null, workspaceId: WS_A }));
    teams.teams.push(new Team({ id: 'far', name: 'Elsewhere', description: null, workspaceId: WS_B }));
    for (const userId of ['ana', 'bob']) await teamMembers.create(new TeamMember({ id: `tm-${userId}`, teamId: 'l1', userId }));
    w.tickets.teamMembers.set('l1', ['ana', 'bob']);
  });

  const assign = (events = new FakeEventPublisher()) => new AssignTicketCommand(
    new AssignTicket(w.tickets, w.statuses()), w.tickets, w.ensurePermission(), events, w.auditLog(),
    new EnsureTicketAssignees(new EnsureTicketAssignee(w.members), teams, new ResolveAssigneePeople(teamMembers, w.members)),
  );
  const asAdmin = { ticketId: 'ticket-a', labelOf: async () => null, workspaceId: WS_A, workspaceName: 'A', workspaceSlug: 'a', userId: 'admin-a', isSystemAdmin: false };

  it('assigning a team takes the ticket out of the queue, as an agent does', async () => {
    await w.tickets.create(makeTicket({ id: 'ticket-a', status: TicketStatus.OPEN }));
    const result = await assign().execute({ ...asAdmin, assignees: [teamAssignee('l1')] });
    expect(result.assignees).toEqual([teamAssignee('l1')]);
    expect((await w.tickets.findById('ticket-a'))!.status).toBe(TicketStatus.PENDING);
  });

  it('takes agents and teams together, each once, and refuses a team of another workspace writing nothing', async () => {
    await w.tickets.create(makeTicket({ id: 'ticket-a', status: TicketStatus.OPEN }));
    await assign().execute({ ...asAdmin, assignees: [agentAssignee('carl'), teamAssignee('l1'), agentAssignee('carl')] });
    expect((await w.tickets.findById('ticket-a'))!.assignees).toEqual([agentAssignee('carl'), teamAssignee('l1')]);
    await expect(assign().execute({ ...asAdmin, assignees: [teamAssignee('far')] })).rejects.toThrow(DomainValidationError);
    expect((await w.tickets.findById('ticket-a'))!.assignees).toEqual([agentAssignee('carl'), teamAssignee('l1')]);
  });

  it('taking the last one out sends work back to the queue', async () => {
    await w.tickets.create(makeTicket({ id: 'ticket-a', status: TicketStatus.IN_PROGRESS, assigneeId: 'carl' }));
    await assign().execute({ ...asAdmin, assignees: [] });
    expect((await w.tickets.findById('ticket-a'))!.status).toBe(TicketStatus.OPEN);
  });

  it('tells the assignment with who it is assigned to before and after', async () => {
    await w.tickets.create(makeTicket({ id: 'ticket-a', status: TicketStatus.IN_PROGRESS, assigneeId: 'carl' }));
    const events = new FakeEventPublisher();
    await assign(events).execute({ ...asAdmin, assignees: [agentAssignee('carl'), teamAssignee('l1')] });
    expect(events.events.find((e) => e.event === 'ticket.assigned')!.data).toMatchObject({
      previousAssignees: [agentAssignee('carl')], assignees: [agentAssignee('carl'), teamAssignee('l1')],
    });
  });

  it('who starts and who stops having it: members of a team count, each person once', async () => {
    const people = new ResolveAssigneePeople(teamMembers);
    expect(await people.changes([agentAssignee('ana')], [agentAssignee('ana'), teamAssignee('l1')])).toEqual({ added: ['bob'], removed: [] });
    expect(await people.changes([teamAssignee('l1')], [agentAssignee('carl')])).toEqual({ added: ['carl'], removed: ['ana', 'bob'] });
  });

  it('a member of an assigned team has it: full access and its first response', async () => {
    const ticket = makeTicket({ id: 'ticket-a', status: TicketStatus.IN_PROGRESS, reporterId: 'customer' });
    ticket.assignees = [teamAssignee('l1')];
    await w.tickets.create(ticket);
    const access = await w.ensureTicketAccess().viewer({ ticketId: 'ticket-a', userId: 'bob', workspaceId: WS_A, isSystemAdmin: false });
    expect(access.level).toBe('full');
    await expect(w.ensureTicketAccess().viewer({ ticketId: 'ticket-a', userId: 'carl', workspaceId: WS_A, isSystemAdmin: false })).rejects.toThrow();

    const record = new RecordTicketReply(w.tickets, new IsWorkspaceTeamMember(w.members, w.users), w.statuses());
    await record.execute({ ticketId: 'ticket-a', authorId: 'carl' });
    expect((await w.tickets.findById('ticket-a'))!.firstResponseAt).toBeNull();
    await record.execute({ ticketId: 'ticket-a', authorId: 'bob' });
    expect((await w.tickets.findById('ticket-a'))!.firstResponseAt).toBeInstanceOf(Date);
  });

  it('an agent who asked for it stays its requester when only their team is assigned', () => {
    const ticket = { reporterId: 'ana', source: TicketSource.PORTAL, assignees: [teamAssignee('l1')] };
    expect(isRequesterOnly(ticket, 'ana')).toBe(true);
    expect(isRequesterOnly({ ...ticket, assignees: [teamAssignee('l1'), agentAssignee('ana')] }, 'ana')).toBe(false);
  });

  it('a deleted team leaves its tickets; work left with nobody goes back to the queue', async () => {
    const alone = makeTicket({ id: 'alone', status: TicketStatus.IN_PROGRESS });
    alone.assignees = [teamAssignee('l1')];
    const shared = makeTicket({ id: 'shared', status: TicketStatus.IN_PROGRESS, assigneeId: 'carl' });
    shared.assignees = [...shared.assignees, teamAssignee('l1')];
    await w.tickets.create(alone);
    await w.tickets.create(shared);

    const released = await new ReleaseTeamTickets(w.tickets, w.statuses()).execute('l1');
    expect(released.map((r) => r.ticket.getId()).sort()).toEqual(['alone', 'shared']);
    expect(await w.tickets.findById('alone')).toMatchObject({ assignees: [], status: TicketStatus.OPEN });
    expect(await w.tickets.findById('shared')).toMatchObject({ assignees: [agentAssignee('carl')], status: TicketStatus.IN_PROGRESS });
  });
  it('a deleted team also stops following and collaborating on tickets, and other teams stay', async () => {
    const participants = new MockTicketTeamParticipantRepository();
    await participants.save(new TicketTeamParticipant({ id: 'p1', ticketId: 't1', teamId: 'l1', role: ParticipantRole.COLLABORATOR }));
    await participants.save(new TicketTeamParticipant({ id: 'p2', ticketId: 't1', teamId: 'l2', role: ParticipantRole.FOLLOWER }));
    await new ReleaseTeamTickets(w.tickets, w.statuses(), participants).execute('l1');
    expect(participants.items.map((p) => p.teamId)).toEqual(['l2']);
  });

  it('refuses a team with no agents in it, writing nothing', async () => {
    teams.teams.push(new Team({ id: 'night', name: 'Night shift', description: null, workspaceId: WS_A }));
    await w.tickets.create(makeTicket({ id: 'ticket-a', status: TicketStatus.OPEN }));
    await expect(assign().execute({ ...asAdmin, assignees: [teamAssignee('night')] })).rejects.toMatchObject({ code: 'team-has-no-agents', message: expect.stringMatching(/no agents/) });
    expect((await w.tickets.findById('ticket-a'))!.status).toBe(TicketStatus.OPEN);
  });

  it('a member who is no longer staff (a contact now) does not stand for the team', async () => {
    w.member('dana', WorkspaceRole.USER);
    await teamMembers.create(new TeamMember({ id: 'tm-dana', teamId: 'l1', userId: 'dana' }));
    const people = new ResolveAssigneePeople(teamMembers, w.members);
    expect((await people.execute([teamAssignee('l1')], WS_A)).sort()).toEqual(['ana', 'bob']);
  });

  it('who asked for it cannot move its status through their team', async () => {
    const ticket = makeTicket({ id: 'ticket-a', status: TicketStatus.IN_PROGRESS, reporterId: 'ana' });
    ticket.assignees = [teamAssignee('l1')];
    ticket.source = TicketSource.PORTAL;
    await w.tickets.create(ticket);
    const command = new ChangeTicketStatusCommand(new ChangeTicketStatus(w.tickets, w.statuses()), w.tickets, w.ensurePermission(), new FakeEventPublisher(), w.auditLog());
    const props = { ticketId: 'ticket-a', status: TicketStatus.RESOLVED, workspaceId: WS_A, workspaceName: 'A', workspaceSlug: 'a', isSystemAdmin: false };
    await expect(command.execute({ ...props, userId: 'ana' })).rejects.toThrow(AccessDeniedError);
    await command.execute({ ...props, userId: 'bob' });
    expect((await w.tickets.findById('ticket-a'))!.status).toBe(TicketStatus.RESOLVED);
  });

  it('a deleted team also leaves the tickets in the bin', async () => {
    const binned = makeTicket({ id: 'binned', status: TicketStatus.IN_PROGRESS });
    binned.assignees = [teamAssignee('l1')];
    await w.tickets.create(binned);
    await w.tickets.softDelete('binned');
    await new ReleaseTeamTickets(w.tickets, w.statuses()).execute('l1');
    expect((await w.tickets.findByIdIncludingDeleted('binned'))!.assignees).toEqual([]);
  });
  it('a missed SLA tells whoever has it, not who asked for it, and nobody when the ticket mutes it', async () => {
    const ticket = makeTicket({ id: 'ticket-a', status: TicketStatus.IN_PROGRESS, reporterId: 'ana', assigneeId: 'carl' });
    ticket.assignees = [...ticket.assignees, teamAssignee('l1')];
    ticket.source = TicketSource.PORTAL;
    const find = new FindSlaBreachRecipients(new ResolveAssigneePeople(teamMembers, w.members));
    expect((await find.execute(ticket)).sort()).toEqual(['bob', 'carl']);
    ticket.teamNotices = { muted: [TicketTeamNotice.SLA_BREACHED], mutedChannels: [] };
    expect(await find.execute(ticket)).toEqual([]);
  });
});
