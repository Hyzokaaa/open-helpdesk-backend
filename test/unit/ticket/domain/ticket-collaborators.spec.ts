import { TicketStatus } from '../../../../src/ticket/domain/enums/ticket-status.enum';
import { ParticipantRole } from '../../../../src/ticket/domain/enums/participant-role.enum';
import { TicketParticipant } from '../../../../src/ticket/domain/entities/ticket-participant';
import { TicketTeamParticipant } from '../../../../src/ticket/domain/entities/ticket-team-participant';
import { EnsureTicketAccess } from '../../../../src/ticket/domain/services/ticket-ensure-access';
import { EnsureCanManageCollaborators } from '../../../../src/ticket/domain/services/ticket-ensure-can-manage-collaborators';
import { TicketTeamParticipate } from '../../../../src/ticket/domain/services/ticket-team-participate';
import { Team } from '../../../../src/team/domain/entities/team';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { AccessDeniedError } from '../../../../src/shared/domain/errors';
import { MockTicketTeamParticipantRepository } from '../../../mocks/mock-ticket-participant.repository';
import { MockTeamRepository } from '../../../mocks/mock-team.repository';
import { TicketWorld, WS_A, makeTicket } from '../application/ticket-security-fixtures';

describe('Collaborators and followers, people and teams', () => {
  let w: TicketWorld;
  let teamParticipants: MockTicketTeamParticipantRepository;
  let teams: MockTeamRepository;
  const viewer = (userId: string) => new EnsureTicketAccess(w.tickets, w.ensurePermission(), w.participants, teamParticipants)
    .viewer({ ticketId: 'ticket-a', userId, workspaceId: WS_A, isSystemAdmin: false });

  beforeEach(async () => {
    w = new TicketWorld();
    teamParticipants = new MockTicketTeamParticipantRepository();
    teams = new MockTeamRepository();
    teams.teams.push(new Team({ id: 'l2', name: 'Level 2', description: null, workspaceId: WS_A }));
    for (const [id, role] of [['sup', WorkspaceRole.SUPERVISOR], ['owner', WorkspaceRole.AGENT], ['fol', WorkspaceRole.AGENT], ['col', WorkspaceRole.AGENT], ['l2agent', WorkspaceRole.AGENT]] as const) w.member(id, role);
    await w.tickets.create(makeTicket({ id: 'ticket-a', status: TicketStatus.IN_PROGRESS, assigneeId: 'owner', reporterId: 'customer' }));
  });

  it('an agent who only follows it reads it without its internal notes; a collaborator reads them', async () => {
    await w.participants.add(new TicketParticipant({ id: 'p1', ticketId: 'ticket-a', userId: 'fol', role: ParticipantRole.FOLLOWER }));
    await w.participants.add(new TicketParticipant({ id: 'p2', ticketId: 'ticket-a', userId: 'col', role: ParticipantRole.COLLABORATOR }));
    expect(await viewer('fol')).toMatchObject({ level: 'readonly', isTeam: false });
    expect(await viewer('col')).toMatchObject({ level: 'readonly', isTeam: true });
    expect(await viewer('owner')).toMatchObject({ level: 'full', isTeam: true });
    expect(await viewer('sup')).toMatchObject({ level: 'full', isTeam: true });
  });

  it('a team collaborating gives its agents the notes; following gives them the ticket only', async () => {
    teamParticipants.members.set('l2', ['l2agent']);
    await teamParticipants.save(new TicketTeamParticipant({ id: 't1', ticketId: 'ticket-a', teamId: 'l2', role: ParticipantRole.FOLLOWER }));
    expect(await viewer('l2agent')).toMatchObject({ level: 'readonly', isTeam: false });
    await teamParticipants.save(new TicketTeamParticipant({ id: 't1', ticketId: 'ticket-a', teamId: 'l2', role: ParticipantRole.COLLABORATOR }));
    expect(await viewer('l2agent')).toMatchObject({ level: 'readonly', isTeam: true });
  });

  it('the agent who asked for it reads no notes because their team collaborates; only when they do themselves', async () => {
    w.member('asker', WorkspaceRole.AGENT);
    await w.tickets.create(makeTicket({ id: 'ticket-ask', status: TicketStatus.IN_PROGRESS, assigneeId: 'owner', reporterId: 'asker' }));
    const asker = () => new EnsureTicketAccess(w.tickets, w.ensurePermission(), w.participants, teamParticipants)
      .viewer({ ticketId: 'ticket-ask', userId: 'asker', workspaceId: WS_A, isSystemAdmin: false });
    teamParticipants.members.set('l2', ['asker']);
    await teamParticipants.save(new TicketTeamParticipant({ id: 't9', ticketId: 'ticket-ask', teamId: 'l2', role: ParticipantRole.COLLABORATOR }));
    expect(await asker()).toMatchObject({ level: 'readonly', isTeam: false, asRequester: true });
    await w.participants.add(new TicketParticipant({ id: 'p9', ticketId: 'ticket-ask', userId: 'asker', role: ParticipantRole.COLLABORATOR }));
    expect(await asker()).toMatchObject({ isTeam: true });
  });

  it('a team collaborating never goes back to following', async () => {
    const participate = new TicketTeamParticipate(w.ids, teamParticipants, teams, w.auditLog());
    const base = { ticketId: 'ticket-a', workspaceId: WS_A, teamId: 'l2', actorId: 'owner', source: 'ui' };
    expect(await participate.execute({ ...base, role: ParticipantRole.COLLABORATOR, reason: 'note-mention' })).toBe(true);
    expect(await participate.execute({ ...base, role: ParticipantRole.FOLLOWER, reason: 'mention' })).toBe(false);
    expect((await teamParticipants.findByTicketId('ticket-a'))[0].role).toBe(ParticipantRole.COLLABORATOR);
  });

  it('collaborators are chosen by admins, supervisors and whoever has the ticket', async () => {
    const can = new EnsureCanManageCollaborators(w.tickets, w.members);
    const as = (userId: string) => can.execute({ ticketId: 'ticket-a', workspaceId: WS_A, userId, isSystemAdmin: false });
    await expect(as('sup')).resolves.toBeUndefined();
    await expect(as('owner')).resolves.toBeUndefined();
    await expect(as('fol')).rejects.toThrow(AccessDeniedError);
  });
});
