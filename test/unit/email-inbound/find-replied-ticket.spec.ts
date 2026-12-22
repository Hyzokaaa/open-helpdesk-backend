import { FindRepliedTicket } from '../../../src/email-inbound/domain/services/inbound-email-find-ticket';
import { extractThreadIds } from '../../../src/email/domain/ticket-email-thread';
import { Comment } from '../../../src/comment/domain/entities/comment';
import { TicketParticipant } from '../../../src/ticket/domain/entities/ticket-participant';
import { ParticipantRole } from '../../../src/ticket/domain/enums/participant-role.enum';
import { MockTicketRepository } from '../../mocks/mock-ticket.repository';
import { MockCommentRepository } from '../../mocks/mock-comment.repository';
import { TicketTeamParticipant } from '../../../src/ticket/domain/entities/ticket-team-participant';
import { MockTicketParticipantRepository, MockTicketTeamParticipantRepository } from '../../mocks/mock-ticket-participant.repository';
import { makeTicket } from '../ticket/application/ticket-security-fixtures';

describe('extractThreadIds', () => {
  it('reads ticket and comment ids from In-Reply-To and References, closest first', () => {
    const ids = extractThreadIds(
      '<comment-C2@help.x.com>',
      '<ticket-T1@help.x.com> <confirmation-T1@help.x.com> <comment-C1@help.x.com> <comment-C2@help.x.com>',
    );
    expect(ids.ticketIds).toEqual(['T1']);
    expect(ids.commentIds).toEqual(['C2', 'C1']);
  });

  it('accepts References as a list and ignores unrelated ids', () => {
    expect(extractThreadIds(undefined, ['<abc@gmail.com>', '<ticket-T9@x.com>'])).toEqual({ ticketIds: ['T9'], commentIds: [] });
    expect(extractThreadIds(null, '<f7a3-aefe@local.test>')).toEqual({ ticketIds: [], commentIds: [] });
  });
});

describe('FindRepliedTicket', () => {
  let tickets: MockTicketRepository;
  let comments: MockCommentRepository;
  let participants: MockTicketParticipantRepository;
  const none = { ticketIds: [], commentIds: [] };

  beforeEach(async () => {
    tickets = new MockTicketRepository();
    comments = new MockCommentRepository();
    participants = new MockTicketParticipantRepository();
    const ticket = makeTicket({ id: 'T1', workspaceId: 'ws-1', reporterId: 'carla' });
    ticket.reference = 'TK-000003';
    await tickets.create(ticket);
    const withOrganization = makeTicket({ id: 'T2', workspaceId: 'ws-1', reporterId: 'carla' });
    withOrganization.reference = 'TK-AVM-8RZSHRY';
    await tickets.create(withOrganization);
    const shortOrganization = makeTicket({ id: 'T3', workspaceId: 'ws-1', reporterId: 'carla' });
    shortOrganization.reference = 'TK-A1-000007';
    await tickets.create(shortOrganization);
    const plain = makeTicket({ id: 'T4', workspaceId: 'ws-1', reporterId: 'carla' });
    plain.reference = 'TK-000042';
    await tickets.create(plain);
    const acme = makeTicket({ id: 'T5', workspaceId: 'ws-1', reporterId: 'carla' });
    acme.reference = 'TK-ACME-000042';
    await tickets.create(acme);
    await tickets.create(makeTicket({ id: 'T-OTHER-WS', workspaceId: 'ws-2' }));
    await comments.create(new Comment({ id: 'C1', content: 'hi', ticketId: 'T1', authorId: 'agent' }));
    participants.seed(new TicketParticipant({ id: 'p1', ticketId: 'T1', userId: 'colega', role: ParticipantRole.FOLLOWER }));
  });

  const find = (props: Partial<Parameters<FindRepliedTicket['execute']>[0]>) =>
    new FindRepliedTicket(tickets, comments, participants).execute({
      thread: none, subject: 'Hola', workspaceId: 'ws-1', senderId: 'carla', ...props,
    });

  it('finds the ticket from its id in the thread', async () => {
    expect((await find({ thread: { ticketIds: ['T1'], commentIds: [] } }))?.getId()).toBe('T1');
  });

  it('finds the ticket of a comment that was answered', async () => {
    expect((await find({ thread: { ticketIds: [], commentIds: ['C1'] } }))?.getId()).toBe('T1');
  });

  it('ignores a ticket of another workspace', async () => {
    expect(await find({ thread: { ticketIds: ['T-OTHER-WS'], commentIds: [] } })).toBeNull();
  });

  it('takes the reference from the staff of a team that is on the ticket', async () => {
    const teams = new MockTicketTeamParticipantRepository();
    teams.members.set('l2', ['nora']);
    const ask = () => new FindRepliedTicket(tickets, comments, participants, teams)
      .execute({ thread: none, subject: 'RE: TK-000003', workspaceId: 'ws-1', senderId: 'nora' });
    expect(await ask()).toBeNull();
    await teams.save(new TicketTeamParticipant({ id: 'tp', ticketId: 'T1', teamId: 'l2', role: ParticipantRole.FOLLOWER }));
    expect((await ask())?.getId()).toBe('T1');
  });

  it('falls back to the reference in the subject for someone taking part in the ticket', async () => {
    expect((await find({ subject: 'RE: La impresora — tk-000003' }))?.getId()).toBe('T1');
    expect((await find({ subject: 'Re: impresora TK-000003', senderId: 'colega' }))?.getId()).toBe('T1');
  });

  it('falls back to a reference with the organization in the subject', async () => {
    expect((await find({ subject: 'Re: [TK-AVM-8RZSHRY] Envío retrasado' }))?.getId()).toBe('T2');
    expect((await find({ subject: 'RE: tk-avm-8rzshry' }))?.getId()).toBe('T2');
    expect((await find({ subject: 'Fwd: TK-A1-000007 impresora' }))?.getId()).toBe('T3');
    expect(await find({ subject: 'Re: TK-AVM-8RZSHRY', senderId: 'stranger' })).toBeNull();
  });

  it('still finds a reference without the organization followed by a word', async () => {
    expect((await find({ subject: 'Re: TK-000003-Impresora' }))?.getId()).toBe('T1');
    expect((await find({ subject: 'Re: TK-000042-Printer' }))?.getId()).toBe('T4');
    expect((await find({ subject: 'Re: TK-000042 - printer' }))?.getId()).toBe('T4');
  });

  it('finds a reference with a hyphenated word glued in front of it', async () => {
    expect((await find({ subject: 'Fwd-TK-000042' }))?.getId()).toBe('T4');
    expect((await find({ subject: 'Wi-Fi-TK-000042 down' }))?.getId()).toBe('T4');
    expect((await find({ subject: 'Fwd-TK-ACME-000042' }))?.getId()).toBe('T5');
  });

  it('finds the form with the organization before the plain one, also followed by a word or in brackets', async () => {
    expect((await find({ subject: 'Re: TK-ACME-000042-Printer' }))?.getId()).toBe('T5');
    expect((await find({ subject: 'Re: [TK-ACME-000042] Printer' }))?.getId()).toBe('T5');
  });

  it('does not add to a ticket whose reference a stranger writes in a subject', async () => {
    expect(await find({ subject: 'Sobre TK-000003', senderId: 'stranger' })).toBeNull();
  });

  it('starts a new conversation when nothing points to a ticket', async () => {
    expect(await find({ subject: 'Nueva consulta' })).toBeNull();
  });
});
