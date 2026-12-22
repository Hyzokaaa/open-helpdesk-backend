import { Department } from '../../../src/department/domain/entities/department';
import { UpdateDepartment } from '../../../src/department/domain/services/department-update';
import { departmentNewTicketAssignees } from '../../../src/department/domain/services/department-new-ticket-assignees-resolver';
import { Team } from '../../../src/team/domain/entities/team';
import { TeamMember } from '../../../src/team/domain/entities/team-member';
import { AssignByDepartmentCommand } from '../../../src/ticket/application/commands/assign-by-department.command';
import { TicketPriority } from '../../../src/ticket/domain/enums/ticket-priority.enum';
import { TicketStatus } from '../../../src/ticket/domain/enums/ticket-status.enum';
import { TicketSource } from '../../../src/ticket/domain/enums/ticket-source.enum';
import { AssignTicket } from '../../../src/ticket/domain/services/ticket-assign';
import { CreateTicket } from '../../../src/ticket/domain/services/ticket-create';
import { EnsureTicketAssignee } from '../../../src/ticket/domain/services/ticket-ensure-assignee';
import { EnsureTicketAssignees } from '../../../src/ticket/domain/services/ticket-ensure-assignees';
import { EnsureTicketPortalAccess } from '../../../src/ticket/domain/services/ticket-portal-access-ensure';
import { ResolveAssigneePeople } from '../../../src/ticket/domain/services/ticket-assignee-people-resolve';
import { agentAssignee, teamAssignee } from '../../../src/ticket/domain/ticket-assignees';
import { WorkspaceRole } from '../../../src/workspace/domain/enums/workspace-role.enum';
import { DomainValidationError } from '../../../src/shared/domain/errors';
import { FakeEventPublisher } from '../../mocks/fake-event-publisher';
import { MockDepartmentRepository } from '../../mocks/mock-department.repository';
import { MockTeamMemberRepository, MockTeamRepository } from '../../mocks/mock-team.repository';
import { TicketWorld, WS_A, WS_B, makeTicket } from '../ticket/application/ticket-security-fixtures';

describe('Where a department sends its new tickets', () => {
  let w: TicketWorld;
  let departments: MockDepartmentRepository;
  let teams: MockTeamRepository;
  let teamMembers: MockTeamMemberRepository;
  const find = () => departmentNewTicketAssignees({ departments, teams, teamMembers, members: w.members });
  const create = (extra: Record<string, unknown> = {}) =>
    new CreateTicket(w.ids, w.tickets, new EnsureTicketPortalAccess(w.ids, w.portalAccesses), w.statuses(), find()).execute({
      name: 'T', description: '', priority: TicketPriority.LOW, categoryId: 'c', workspaceId: WS_A, reporterId: 'customer', tagIds: [], departmentId: 'support', ...extra,
    });
  const statusId = async (status: TicketStatus) => (await w.statuses().defaultFor(WS_A, status)).getId();

  beforeEach(async () => {
    w = new TicketWorld();
    departments = new MockDepartmentRepository();
    teams = new MockTeamRepository();
    teamMembers = new MockTeamMemberRepository();
    w.member('ana', WorkspaceRole.AGENT);
    w.member('bob', WorkspaceRole.AGENT);
    teams.teams.push(new Team({ id: 'l1', name: 'Level 1', description: null, workspaceId: WS_A }));
    teams.teams.push(new Team({ id: 'empty', name: 'Nobody', description: null, workspaceId: WS_A }));
    await teamMembers.create(new TeamMember({ id: 'tm', teamId: 'l1', userId: 'bob' }));
    departments.departments.push(new Department({ id: 'support', name: 'Support', description: null, workspaceId: WS_A, newTicketAssignees: [teamAssignee('l1'), agentAssignee('ana')] }));
    departments.departments.push(new Department({ id: 'sales', name: 'Sales', description: null, workspaceId: WS_A }));
  });

  it('assigns a new ticket, which starts as work, and says the department did it', async () => {
    const { ticket, assignedByDepartment } = await create();
    expect(ticket.assignees).toEqual([teamAssignee('l1'), agentAssignee('ana')]);
    expect(ticket.status).toBe(TicketStatus.PENDING);
    expect(assignedByDepartment).toBe(true);
  });

  it('leaves it in the queue without the setting, without a department or with one of another workspace', async () => {
    for (const extra of [{ departmentId: 'sales' }, { departmentId: null }, { workspaceId: WS_B }]) {
      const { ticket, assignedByDepartment } = await create(extra);
      expect(ticket).toMatchObject({ assignees: [], status: TicketStatus.OPEN });
      expect(assignedByDepartment).toBeUndefined();
    }
  });

  it('whoever a rule names wins over the department', async () => {
    const { ticket, assignedByDepartment } = await create({ assignees: [agentAssignee('bob')] });
    expect(ticket.assignees).toEqual([agentAssignee('bob')]);
    expect(assignedByDepartment).toBeUndefined();
  });

  it('a work status asked for with nobody is met by the department; the queue and closed ones assign nobody', async () => {
    expect((await create({ statusId: await statusId(TicketStatus.IN_PROGRESS) })).ticket).toMatchObject({ status: TicketStatus.IN_PROGRESS, assignees: [teamAssignee('l1'), agentAssignee('ana')] });
    for (const status of [TicketStatus.OPEN, TicketStatus.RESOLVED, TicketStatus.DISCARDED]) {
      expect((await create({ statusId: await statusId(status) })).ticket).toMatchObject({ status, assignees: [] });
    }
  });

  it('who can no longer take tickets drops out: an empty team, a contact, somebody gone', async () => {
    w.member('contact', WorkspaceRole.USER);
    departments.departments[0].newTicketAssignees = [teamAssignee('empty'), agentAssignee('contact'), agentAssignee('gone'), agentAssignee('ana')];
    expect((await create()).ticket.assignees).toEqual([agentAssignee('ana')]);
    departments.departments[0].newTicketAssignees = [teamAssignee('empty')];
    expect((await create()).ticket.status).toBe(TicketStatus.OPEN);
  });

  describe('a ticket moved to the department', () => {
    const move = async (ticket: ReturnType<typeof makeTicket>, events = new FakeEventPublisher()) => {
      ticket.departmentId = 'support';
      await w.tickets.create(ticket);
      const command = new AssignByDepartmentCommand(new AssignTicket(w.tickets, w.statuses()), find(), events, w.auditLog(), async () => 'Level 1 (team)');
      return command.execute({ ticket, workspaceId: WS_A, workspaceName: 'A', workspaceSlug: 'a', userId: 'ana' });
    };

    it('from the queue goes to its assignees, told and recorded', async () => {
      const events = new FakeEventPublisher();
      await move(makeTicket({ id: 'ticket-a', status: TicketStatus.OPEN }), events);
      expect(await w.tickets.findById('ticket-a')).toMatchObject({ status: TicketStatus.PENDING, assignees: [teamAssignee('l1'), agentAssignee('ana')] });
      expect(events.events.map((e) => e.event)).toEqual(['ticket.assigned', 'ticket.statusChanged']);
      expect(w.audit.entries[0].metadata).toMatchObject({ reason: 'department' });
    });

    it('already assigned, or closed, is left alone', async () => {
      expect(await move(makeTicket({ id: 'has', status: TicketStatus.PENDING, assigneeId: 'bob' }))).toBeNull();
      expect(await move(makeTicket({ id: 'done', status: TicketStatus.RESOLVED }))).toBeNull();
    });
  });

  it('only who is added to the setting is checked, so one who dropped out never blocks a change', async () => {
    const people = new ResolveAssigneePeople(teamMembers, w.members);
    const update = new UpdateDepartment(departments, new EnsureTicketAssignees(new EnsureTicketAssignee(w.members), teams, people));
    const base = { id: 'support', workspaceId: WS_A };
    departments.departments[0].newTicketAssignees = [agentAssignee('gone')];
    const saved = await update.execute({ ...base, newTicketAssignees: [agentAssignee('gone'), teamAssignee('l1')] });
    expect(saved.newTicketAssignees).toEqual([agentAssignee('gone'), teamAssignee('l1')]);
    await expect(update.execute({ ...base, newTicketAssignees: [teamAssignee('empty')] })).rejects.toThrow(DomainValidationError);
    expect((await update.execute({ ...base, newTicketAssignees: [] })).newTicketAssignees).toEqual([]);
  });

  describe('never to the one who asked for it', () => {
    it('leaves out the agent who asks, and gives it to the rest', async () => {
      const { ticket, departmentSkipped } = await create({ reporterId: 'ana' });
      expect(ticket.assignees).toEqual([teamAssignee('l1')]);
      expect(departmentSkipped).toEqual([agentAssignee('ana')]);
    });

    it('with nobody else named, leaves it in the queue', async () => {
      departments.departments[0].newTicketAssignees = [agentAssignee('ana')];
      const { ticket, assignedByDepartment, departmentSkipped } = await create({ reporterId: 'ana' });
      expect(ticket).toMatchObject({ assignees: [], status: TicketStatus.OPEN });
      expect(assignedByDepartment).toBeUndefined();
      expect(departmentSkipped).toEqual([agentAssignee('ana')]);
    });

    it('leaves out a team whose only agent asked for it, but not a team with others in it', async () => {
      departments.departments[0].newTicketAssignees = [teamAssignee('l1')];
      expect((await create({ reporterId: 'bob' })).ticket.assignees).toEqual([]);
      await teamMembers.create(new TeamMember({ id: 'tm2', teamId: 'l1', userId: 'ana' }));
      expect((await create({ reporterId: 'bob' })).ticket.assignees).toEqual([teamAssignee('l1')]);
    });

    it('compares with who asks, not who registers it for a customer; and leaves nobody out of what the API opens', async () => {
      expect((await create({ reporterId: 'customer', registeredById: 'ana' })).ticket.assignees).toEqual([teamAssignee('l1'), agentAssignee('ana')]);
      expect((await create({ reporterId: 'ana', source: TicketSource.API })).ticket.assignees).toEqual([teamAssignee('l1'), agentAssignee('ana')]);
    });

    it('whoever a rule or a person names is not changed: that is a decision', async () => {
      expect((await create({ reporterId: 'ana', assignees: [agentAssignee('ana')] })).ticket.assignees).toEqual([agentAssignee('ana')]);
    });

    it('also when a ticket of theirs moves to the department, and its history says why', async () => {
      departments.departments[0].newTicketAssignees = [agentAssignee('ana')];
      const ticket = makeTicket({ id: 'ticket-ana', status: TicketStatus.OPEN, reporterId: 'ana' });
      ticket.departmentId = 'support';
      await w.tickets.create(ticket);
      const result = await new AssignByDepartmentCommand(new AssignTicket(w.tickets, w.statuses()), find(), new FakeEventPublisher(), w.auditLog(), async (list) => list.map((a) => a.id).join(', '))
        .execute({ ticket, workspaceId: WS_A, workspaceName: 'A', workspaceSlug: 'a', userId: 'bob' });
      expect(result).toBeNull();
      expect(await w.tickets.findById('ticket-ana')).toMatchObject({ assignees: [], status: TicketStatus.OPEN });
      expect(w.audit.entries[0].metadata).toMatchObject({ reason: 'department', skippedForRequester: 'ana', requester: 'ana' });
    });
  });
});
