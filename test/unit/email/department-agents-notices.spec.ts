import { EVERY_FEATURE } from '../../helpers/workspace-features';
import { TicketCreatedHandler } from '../../../src/email/handlers/ticket-created.handler';
import { TicketDepartmentMovedHandler } from '../../../src/email/handlers/ticket-department-moved.handler';
import { TICKET_MOVED_TO_DEPARTMENT_EVENT, TicketCreatedEvent, TicketMovedToDepartmentEvent } from '../../../src/email/domain/events';
import { SendEmailParams } from '../../../src/email/domain/email.service';
import { Department } from '../../../src/department/domain/entities/department';
import { DepartmentMember } from '../../../src/department/domain/entities/department-member';
import { DepartmentTeam } from '../../../src/department/domain/entities/department-team';
import { departmentNewTicketAssignees } from '../../../src/department/domain/services/department-new-ticket-assignees-resolver';
import { Mailbox } from '../../../src/mailbox/domain/entities/mailbox';
import { Notification } from '../../../src/notification/domain/entities/notification';
import { MATRIX_PERSONAL_NOTICE_EVENT, MatrixPersonalNoticeEvent } from '../../../src/notification/domain/matrix-personal-notice';
import { TeamMember } from '../../../src/team/domain/entities/team-member';
import { AssignByDepartmentCommand } from '../../../src/ticket/application/commands/assign-by-department.command';
import { UpdateTicketCommand } from '../../../src/ticket/application/commands/update-ticket.command';
import { Ticket } from '../../../src/ticket/domain/entities/ticket';
import { TicketParticipant } from '../../../src/ticket/domain/entities/ticket-participant';
import { ParticipantRole } from '../../../src/ticket/domain/enums/participant-role.enum';
import { TicketPriority } from '../../../src/ticket/domain/enums/ticket-priority.enum';
import { TicketSource } from '../../../src/ticket/domain/enums/ticket-source.enum';
import { TicketStatus } from '../../../src/ticket/domain/enums/ticket-status.enum';
import { TeamNoticeChannel, TicketTeamNotice } from '../../../src/ticket/domain/enums/ticket-team-notice.enum';
import { AssignTicket } from '../../../src/ticket/domain/services/ticket-assign';
import { CreateTicket } from '../../../src/ticket/domain/services/ticket-create';
import { EnsureTicketPortalAccess } from '../../../src/ticket/domain/services/ticket-portal-access-ensure';
import { UpdateTicket } from '../../../src/ticket/domain/services/ticket-update';
import { agentAssignee } from '../../../src/ticket/domain/ticket-assignees';
import { ValidateCustomFieldValues } from '../../../src/custom-field/domain/services/custom-field-validate-values';
import { Workspace } from '../../../src/workspace/domain/entities/workspace';
import { WorkspaceMember } from '../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../src/workspace/domain/enums/workspace-role.enum';
import { WorkspaceLinks } from '../../../src/shared/domain/workspace-links';
import { FakeEventPublisher } from '../../mocks/fake-event-publisher';
import { MockDepartmentMemberRepository, MockDepartmentRepository, MockDepartmentTeamRepository } from '../../mocks/mock-department.repository';
import { MockMailboxRepository } from '../../mocks/mock-mailbox.repository';
import { MockNotificationPreferenceRepository } from '../../mocks/mock-notification-preference.repository';
import { MockTeamMemberRepository, MockTeamRepository } from '../../mocks/mock-team.repository';
import { TicketWorld, WS_A, makeTicket, makeUser } from '../ticket/application/ticket-security-fixtures';

/**
 * A department's agents hear of what waits in it with nobody assigned: a new ticket, or one moved
 * there. Billing has Ana (directly), Bob (through a team) and Cleo (both ways); Support has Sam.
 */
describe('What a department\'s agents hear of its tickets', () => {
  let w: TicketWorld;
  let departments: MockDepartmentRepository;
  let departmentMembers: MockDepartmentMemberRepository;
  let departmentTeams: MockDepartmentTeamRepository;
  let teamMembers: MockTeamMemberRepository;
  let preferences: MockNotificationPreferenceRepository;
  let mailboxes: MockMailboxRepository;
  let events: FakeEventPublisher;
  let bell: Notification[];
  let sent: SendEmailParams[];
  let live: boolean;

  const join = async (departmentId: string, ...ids: string[]) => {
    for (const userId of ids) await departmentMembers.create(new DepartmentMember({ id: `${departmentId}-${userId}`, departmentId, userId }));
  };
  /** Everything on but what is given; Matrix too. */
  const prefer = (userId: string, off: Record<string, boolean> = {}) => preferences.seed({
    userId, inAppEnabled: true, emailEnabled: true, matrixEnabled: true, inAppTicketCreated: true, emailTicketCreated: true, matrixTicketCreated: true, ...off,
  } as any);

  beforeEach(async () => {
    w = new TicketWorld();
    departments = new MockDepartmentRepository();
    departmentMembers = new MockDepartmentMemberRepository();
    departmentTeams = new MockDepartmentTeamRepository();
    teamMembers = new MockTeamMemberRepository();
    preferences = new MockNotificationPreferenceRepository();
    mailboxes = new MockMailboxRepository();
    events = new FakeEventPublisher();
    bell = [];
    sent = [];
    live = true;
    for (const id of ['ana', 'bob', 'cleo', 'sam']) person(id, WorkspaceRole.AGENT);
    person('admin', WorkspaceRole.ADMIN);
    person('customer', WorkspaceRole.USER);
    for (const [id, name] of [['billing', 'Billing'], ['support', 'Support']]) departments.departments.push(new Department({ id, name, description: null, workspaceId: WS_A }));
    await join('billing', 'ana', 'cleo');
    await join('support', 'sam');
    departmentTeams.links.push(new DepartmentTeam({ id: 'dt', departmentId: 'billing', teamId: 'l1' }));
    for (const userId of ['bob', 'cleo']) await teamMembers.create(new TeamMember({ id: `l1-${userId}`, teamId: 'l1', userId }));
  });

  function person(id: string, role: WorkspaceRole, extra: { suspended?: boolean; isActive?: boolean } = {}): void {
    const user = makeUser(id);
    user.isActive = extra.isActive ?? true;
    w.users.seed(user);
    w.members.seed(new WorkspaceMember({ id: `m-${id}`, workspaceId: WS_A, userId: id, role, suspended: extra.suspended }));
  }

  const emailService = { send: async (p: SendEmailParams) => { sent.push(p); return { success: true }; } };
  const frontend = { links: async (_id: string, slug: string) => new WorkspaceLinks('https://app.example', slug, false) };
  const workspaces = { findById: async (id: string) => (live ? new Workspace({ id, name: 'Acme', slug: 'acme', description: '' }) : null) };
  const none = { findById: async () => null, findByWorkspaceId: async () => null, findByTicketId: async () => [] };
  const notifications = { create: async (n: Notification) => { bell.push(n); } };

  const openTicket = async (extra: Partial<Ticket> = {}): Promise<Ticket> => {
    const ticket = makeTicket({ id: 't1', workspaceId: WS_A, reporterId: 'customer', status: TicketStatus.OPEN });
    Object.assign(ticket, { departmentId: 'billing', source: TicketSource.PORTAL }, extra);
    await w.tickets.create(ticket);
    return ticket;
  };

  const arrives = async (ticket: Ticket, extra: Partial<TicketCreatedEvent> = {}) => {
    await new (TicketCreatedHandler as any)(
      emailService, w.users, notifications, preferences, w.ids, mailboxes, w.tickets, w.participants, none, w.audit, w.members, frontend, none, workspaces,
      w.portalAccesses, events, undefined, undefined, teamMembers, none, departments, departmentMembers, departmentTeams,
    ).handle({
      ticketId: ticket.getId(), ticketName: ticket.name, priority: ticket.priority, categoryId: '', reporterId: ticket.reporterId, reporterName: 'Someone',
      workspaceId: WS_A, workspaceName: 'Acme', workspaceSlug: 'acme', portalToken: 'x', ...extra,
    });
  };

  const newTicket = async (extra: Partial<Ticket> = {}, event: Partial<TicketCreatedEvent> = {}) => arrives(await openTicket(extra), event);

  /** Edits the ticket as the app does, then lets the notices hear of it. */
  const move = async (departmentId: string | null, by = 'admin') => {
    const find = departmentNewTicketAssignees({ departments, teams: new MockTeamRepository(), teamMembers, members: w.members });
    await new UpdateTicketCommand(
      new UpdateTicket(w.tickets), w.tickets, w.ensurePermission(), w.auditLog(), new ValidateCustomFieldValues({ findByWorkspaceId: async () => [] } as any, EVERY_FEATURE),
      undefined, undefined, events, new AssignByDepartmentCommand(new AssignTicket(w.tickets, w.statuses()), find, events, w.auditLog(), async () => null),
    ).execute({ ticketId: 't1', workspaceId: WS_A, workspaceName: 'Acme', workspaceSlug: 'acme', userId: by, isSystemAdmin: false, departmentId });
    for (const { data } of events.events.filter((e) => e.event === TICKET_MOVED_TO_DEPARTMENT_EVENT)) await movedHandler().handle(data as TicketMovedToDepartmentEvent);
  };
  const movedHandler = (): TicketDepartmentMovedHandler => new (TicketDepartmentMovedHandler as any)(
    emailService, w.users, notifications, preferences, w.ids, mailboxes, w.tickets, none, w.audit, w.members, frontend, none, workspaces,
    events, departments, departmentMembers, departmentTeams, teamMembers,
  );

  const inApp = () => bell.map((n) => n.userId).sort();
  /** The agents' emails, without the customer's confirmation. */
  const emailed = () => sent.flatMap((s) => s.to as string[]).map((a) => a.split('@')[0]).filter((id) => id !== 'customer').sort();
  const chats = () => events.events.filter((e) => e.event === MATRIX_PERSONAL_NOTICE_EVENT).map((e) => e.data as MatrixPersonalNoticeEvent);
  const chatted = () => chats().flatMap((c) => c.userIds).sort();

  describe('a new ticket', () => {
    it('with nobody assigned reaches its agents, direct and through a team, once each, on every channel', async () => {
      for (const id of ['ana', 'bob', 'cleo', 'admin']) prefer(id);
      await newTicket();
      for (const told of [inApp(), emailed(), chatted()]) expect(told).toEqual(['admin', 'ana', 'bob', 'cleo']);
      expect(chats()[0].kind).toBe('ticket-created');
    });

    it('already assigned tells who has it and the admins, as ever', async () => {
      await newTicket({ assignees: [agentAssignee('sam')] });
      expect(inApp()).toEqual(['admin', 'sam']);
    });

    it('its department assigns on arrival is not told to the rest of the department', async () => {
      departments.departments[0].newTicketAssignees = [agentAssignee('ana')];
      const find = departmentNewTicketAssignees({ departments, teams: new MockTeamRepository(), teamMembers, members: w.members });
      const { ticket } = await new CreateTicket(w.ids, w.tickets, new EnsureTicketPortalAccess(w.ids, w.portalAccesses), w.statuses(), find).execute({
        name: 'T', description: '', priority: TicketPriority.LOW, categoryId: 'c', workspaceId: WS_A, reporterId: 'customer', tagIds: [], departmentId: 'billing',
      });
      await arrives(ticket);
      expect(inApp()).toEqual(['admin', 'ana']);
    });

    it('tells an admin who is of the department and follows it only once', async () => {
      await join('billing', 'admin');
      await w.participants.add(new TicketParticipant({ id: 'p', ticketId: 't1', userId: 'admin', role: ParticipantRole.FOLLOWER }));
      await newTicket();
      expect(inApp()).toEqual(['admin', 'ana', 'bob', 'cleo']);
      expect(emailed()).toEqual(['admin', 'ana', 'bob', 'cleo']);
    });

    it('never reaches a customer left in the department, someone suspended, deactivated or gone', async () => {
      person('contact', WorkspaceRole.USER);
      person('away', WorkspaceRole.AGENT, { suspended: true });
      person('off', WorkspaceRole.AGENT, { isActive: false });
      w.users.seed(makeUser('gone'));
      await join('billing', 'contact', 'away', 'off', 'gone');
      await newTicket();
      expect(inApp()).toEqual(['admin', 'ana', 'bob', 'cleo']);
      expect(emailed()).toEqual(['admin', 'ana', 'bob', 'cleo']);
    });

    it('an agent of the department asked for is their request, not their work: only the confirmation', async () => {
      await newTicket({ reporterId: 'ana' });
      expect(inApp()).toEqual(['admin', 'bob', 'cleo']);
      expect(sent.filter((s) => (s.to as string[]).includes('ana@example.com'))).toHaveLength(1);
      expect(w.audit.entries.filter((e) => (e.metadata as any)?.to?.includes('ana@example.com')).map((e) => (e.metadata as any).type)).toEqual(['confirmation']);
    });

    it.each([[TicketSource.API, { reporterId: 'ana' }], [TicketSource.UI, { registeredById: 'ana' }]])('one they opened themselves (%s) follows their "my own actions" switches', async (source, who) => {
      prefer('ana', { inAppOwnActions: false });
      await newTicket({ source, ...who });
      expect(inApp()).toEqual(['admin', 'bob', 'cleo']);
      expect(emailed()).toContain('ana');
    });

    it('silenced on the ticket is silent for the department too', async () => {
      await newTicket({ teamNotices: { muted: [TicketTeamNotice.CREATED], mutedChannels: [] } });
      expect([...inApp(), ...emailed()]).toEqual([]);
    });

    it.each([['inAppTicketCreated', 0, 1, 1], ['emailTicketCreated', 1, 0, 1], ['matrixTicketCreated', 1, 1, 0]])('leaves out the channel where %s is off', async (key, app, mail, chat) => {
      prefer('ana', { [key]: false });
      await newTicket();
      const count = (list: string[]) => list.filter((id) => id === 'ana').length;
      expect([count(inApp()), count(emailed()), count(chatted())]).toEqual([app, mail, chat]);
    });

    it('sends no email to whom the workspace stopped emailing', async () => {
      (await w.members.findByWorkspaceAndUser(WS_A, 'ana'))!.emailsDisabled = true;
      await newTicket();
      expect(emailed()).toEqual(['admin', 'bob', 'cleo']);
      expect(inApp()).toContain('ana');
    });

    it('is not told again on the channels where an email rule already told them; the admins as ever', async () => {
      await newTicket({}, { toldByRule: { inApp: ['ana', 'admin'], email: ['bob'], matrix: [] } });
      expect(inApp()).toEqual(['admin', 'bob', 'cleo']);
      expect(emailed()).toEqual(['admin', 'ana', 'cleo']);
    });

    it('without a department, or in a deleted one, tells only the admins', async () => {
      await newTicket({ departmentId: null });
      expect(inApp()).toEqual(['admin']);
      bell.length = 0;
      await departments.softDelete('billing');
      await newTicket();
      expect(inApp()).toEqual(['admin']);
    });

    it('from old mail is told to the admins and the customer, not to the department', async () => {
      await newTicket({}, { oldMail: true });
      for (const told of [inApp(), emailed()]) expect(told).toEqual(['admin']);
      expect(sent.filter((s) => (s.to as string[]).includes('customer@example.com'))).toHaveLength(1);
    });

    // Without teamNotices: a rule that resolves it and says to tell the team
    it.each([TicketStatus.RESOLVED, TicketStatus.DISCARDED])('already %s when it is told has nothing left to take: the department does not hear of it', async (status) => {
      for (const id of ['ana', 'bob', 'cleo', 'admin']) prefer(id);
      await newTicket({ status });
      for (const told of [inApp(), emailed(), chatted()]) expect(told).toEqual(['admin']);
    });

    it('already closed still reaches a supervisor and an agent of the department who follows it', async () => {
      person('boss', WorkspaceRole.SUPERVISOR);
      for (const userId of ['boss', 'ana']) await w.participants.add(new TicketParticipant({ id: `p-${userId}`, ticketId: 't1', userId, role: ParticipantRole.FOLLOWER }));
      await newTicket({ status: TicketStatus.RESOLVED });
      expect(inApp()).toEqual(['admin', 'ana', 'boss']);
    });

    it('in a suspended workspace tells nobody', async () => {
      live = false;
      await newTicket();
      expect([...inApp(), ...emailed()]).toEqual([]);
    });
  });

  describe('a ticket moved to another department', () => {
    it('with nobody assigned tells the new one\'s agents by name of the department, not the old one\'s nor every admin', async () => {
      for (const id of ['ana', 'bob', 'cleo', 'sam', 'admin']) prefer(id);
      mailboxes.seed(new Mailbox({ id: 'mb', address: 'help@acme.example', workspaceId: WS_A, isActive: true }));
      await openTicket({ departmentId: 'support', mailboxId: 'mb' });
      await move('billing');
      for (const told of [inApp(), emailed(), chatted()]) expect(told).toEqual(['ana', 'bob', 'cleo']);
      expect(bell[0]).toMatchObject({ type: 'ticket-moved-to-department', title: 'Billing: Printer on fire', ticketId: 't1' });
      expect(chats()[0]).toMatchObject({ kind: 'moved-to-department', departmentName: 'Billing' });
      expect(sent[0]).toMatchObject({ subject: '[Acme] Moved to Billing: Printer on fire', replyTo: 'help@acme.example', inReplyTo: '<ticket-t1@acme.example>', references: '<ticket-t1@acme.example>' });
      expect(sent[0].messageId).not.toBe('<ticket-t1@acme.example>');
    });

    it('from no department counts as a move', async () => {
      await openTicket({ departmentId: null });
      await move('billing');
      expect(inApp()).toEqual(['ana', 'bob', 'cleo']);
    });

    it('and assigned by it is told only as an assignment, once the assignment is made', async () => {
      departments.departments[0].newTicketAssignees = [agentAssignee('ana')];
      await openTicket({ departmentId: 'support' });
      await move('billing');
      expect(inApp()).toEqual([]);
      const order = events.events.map((e) => e.event);
      expect(order.indexOf('ticket.assigned')).toBeGreaterThanOrEqual(0);
      expect(order.indexOf('ticket.assigned')).toBeLessThan(order.indexOf(TICKET_MOVED_TO_DEPARTMENT_EVENT));
    });

    it('that somebody already has tells nobody', async () => {
      await openTicket({ departmentId: 'support', assignees: [agentAssignee('sam')], status: TicketStatus.PENDING });
      await move('billing');
      expect(inApp()).toEqual([]);
    });

    it.each([TicketStatus.RESOLVED, TicketStatus.DISCARDED])('once %s tells nobody', async (status) => {
      await openTicket({ departmentId: 'support', status });
      await move('billing');
      expect(inApp()).toEqual([]);
    });

    it('left without a department, or where it was, is no move', async () => {
      await openTicket({ departmentId: 'billing' });
      await move('billing');
      await move(null);
      expect(events.events.filter((e) => e.event === TICKET_MOVED_TO_DEPARTMENT_EVENT)).toEqual([]);
      expect(inApp()).toEqual([]);
    });

    it('that moved on, or whose department was deleted, before it is told tells nobody', async () => {
      await openTicket({ departmentId: 'support' });
      const event = { ticketId: 't1', movedById: 'admin', workspaceId: WS_A, workspaceName: 'Acme', workspaceSlug: 'acme' };
      await movedHandler().handle({ ...event, departmentId: 'billing' });
      await departments.softDelete('support');
      await movedHandler().handle({ ...event, departmentId: 'support' });
      expect(inApp()).toEqual([]);
    });

    it('by one of its agents follows their "my own actions" switches', async () => {
      prefer('ana', { emailOwnActions: false });
      await openTicket({ departmentId: 'support' });
      await move('billing', 'ana');
      expect(inApp()).toEqual(['ana', 'bob', 'cleo']);
      expect(emailed()).toEqual(['bob', 'cleo']);
    });

    it('does not tell the agent of the department who asked for it', async () => {
      await openTicket({ departmentId: 'support', reporterId: 'ana' });
      await move('billing');
      expect(inApp()).toEqual(['bob', 'cleo']);
    });

    it('is silenced with the ticket\'s assignment notices, not with its "new ticket" one', async () => {
      const ticket = await openTicket({ departmentId: 'support', teamNotices: { muted: [TicketTeamNotice.CREATED], mutedChannels: [TeamNoticeChannel.EMAIL] } });
      await move('billing');
      expect(inApp()).toEqual(['ana', 'bob', 'cleo']);
      expect(emailed()).toEqual([]);
      bell.length = 0;
      ticket.departmentId = 'support';
      ticket.teamNotices = { muted: [TicketTeamNotice.ASSIGNMENT], mutedChannels: [] };
      await w.tickets.update(ticket);
      events.events.length = 0;
      await move('billing');
      expect(inApp()).toEqual([]);
    });
  });
});
