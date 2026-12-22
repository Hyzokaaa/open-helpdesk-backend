import { RouteInboundEmail } from '../../../../src/email-inbound/domain/services/route-inbound-email';
import { ParsedInboundEmail, ImapEmailParser } from '../../../../src/email-inbound/infrastructure/imap/imap-email-parser';
import { automaticEmailReason, readEmailHeaders } from '../../../../src/email-inbound/domain/automatic-email';
import { AutomaticEmailReason } from '../../../../src/email-inbound/domain/enums/automatic-email-reason.enum';
import { ownAddressMatch } from '../../../../src/email-inbound/domain/own-address';
import { CreateUser } from '../../../../src/user/domain/services/user-create';
import { AddWorkspaceMember } from '../../../../src/workspace/domain/services/workspace-add-member';
import { CreateTicket } from '../../../../src/ticket/domain/services/ticket-create';
import { CreateComment } from '../../../../src/comment/domain/services/comment-create';
import { EnsureTicketPortalAccess } from '../../../../src/ticket/domain/services/ticket-portal-access-ensure';
import { ApplyMailboxCustomerNoticesToOpenTickets } from '../../../../src/ticket/domain/services/ticket-customer-notices-apply-mailbox';
import { ResolveTicketCustomerNotices } from '../../../../src/ticket/domain/services/ticket-customer-notices-resolve';
import { followsMailbox, cleanCustomerNotices } from '../../../../src/ticket/domain/customer-notices';
import { TicketCustomerNotice } from '../../../../src/ticket/domain/enums/ticket-customer-notice.enum';
import { Mailbox } from '../../../../src/mailbox/domain/entities/mailbox';
import { MailboxType } from '../../../../src/mailbox/domain/enums/mailbox-type.enum';
import { Workspace } from '../../../../src/workspace/domain/entities/workspace';
import { WorkspaceMember } from '../../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { WorkspaceEmailSender } from '../../../../src/workspace/domain/entities/workspace-email-sender';
import { User } from '../../../../src/user/domain/entities/user';
import { NewCommentEvent } from '../../../../src/email/domain/events';
import { MockMailboxRepository } from '../../../mocks/mock-mailbox.repository';
import { MockUserRepository } from '../../../mocks/mock-user.repository';
import { MockWorkspaceMemberRepository } from '../../../mocks/mock-workspace-member.repository';
import { MockWorkspaceRepository } from '../../../mocks/mock-workspace.repository';
import { MockTicketRepository } from '../../../mocks/mock-ticket.repository';
import { MockCommentRepository } from '../../../mocks/mock-comment.repository';
import { MockTicketPortalAccessRepository } from '../../../mocks/mock-ticket-portal-access.repository';
import { MockWorkspaceEmailSenderRepository } from '../../../mocks/mock-workspace-email-sender.repository';
import { fakeTicketStatusCatalog } from '../../../mocks/mock-workspace-ticket-status.repository';
import { FakeIdGenerator } from '../../../mocks/fake-id-generator';
import { FakePasswordHasher } from '../../../mocks/fake-password-hasher';
import { FakeEventPublisher } from '../../../mocks/fake-event-publisher';

const WS = 'ws-1';

/** Acme's abuse desk: its own address, an exact alias and a wildcard for a whole subdomain. */
const abuseDesk = () => new Mailbox({
  id: 'mb-abuse', address: 'abuse@acme.example', workspaceId: WS, isActive: true, type: MailboxType.IMAP,
  addressMode: 'aliases', acceptedAddresses: ['security@acme.example', '*@desk.acme.example'],
});

const person = (id: string, email: string) => new User({
  id, email, password: 'x', firstName: id, lastName: '', isActive: true, isSystemAdmin: false,
  isEmailVerified: true, language: 'en', theme: 'system',
});

const email = (overrides: Partial<ParsedInboundEmail> = {}): ParsedInboundEmail => ({
  fromAddress: 'reporter@isp.example',
  toAddresses: ['abuse@acme.example'],
  subject: 'Spam from your network',
  body: 'Details inside',
  thread: { ticketIds: [], commentIds: [] },
  attachments: [],
  mailboxId: 'mb-abuse',
  ...overrides,
});

function setup() {
  const mailboxes = new MockMailboxRepository();
  mailboxes.seed(abuseDesk());
  const users = new MockUserRepository();
  const members = new MockWorkspaceMemberRepository();
  const workspaces = new MockWorkspaceRepository();
  workspaces.seed(new Workspace({ id: WS, name: 'Acme', slug: 'acme', description: '' }));
  const tickets = new MockTicketRepository();
  const comments = new MockCommentRepository();
  const events = new FakeEventPublisher();
  const senders = new MockWorkspaceEmailSenderRepository(mailboxes);
  const ids = new FakeIdGenerator();
  const recordReply = { execute: jest.fn(async () => null) };
  const followTicket = { execute: jest.fn(async () => undefined) };

  const router = new RouteInboundEmail(
    mailboxes, users, members, workspaces, tickets,
    new CreateUser(ids, users, new FakePasswordHasher()),
    new AddWorkspaceMember(ids, members),
    new CreateTicket(ids, tickets, new EnsureTicketPortalAccess(ids, new MockTicketPortalAccessRepository()), fakeTicketStatusCatalog()),
    new CreateComment(ids, comments),
    events,
    undefined, undefined, undefined, undefined, undefined, undefined,
    followTicket as any,
    undefined,
    recordReply,
    undefined,
    senders,
  );
  return { router, users, members, tickets, comments, events, senders, recordReply, followTicket, workspaces };
}

describe('An email the helpdesk sent, coming back from one of its own addresses', () => {
  it.each([
    ['the main address of the mailbox that read it', 'abuse@acme.example'],
    ['an exact alias of it, whatever the case', 'Security@Acme.example'],
  ])('is rejected when it comes from %s', async (_what, from) => {
    const { router, tickets, comments, users } = setup();

    const result = await router.execute(email({ fromAddress: from.toLowerCase(), sentByHelpdesk: true }));

    expect(result).toEqual({ action: 'rejected', reason: 'own-address' });
    expect(tickets.getAll()).toHaveLength(0);
    expect(comments.getAll()).toHaveLength(0);
    // Nobody is created for it either
    expect(await users.findByEmail(from.toLowerCase())).toBeNull();
  });

  it.each([
    ['the main address of the mailbox', 'abuse@acme.example'],
    ['an exact alias of it', 'security@acme.example'],
  ])('takes it from %s without the helpdesk\'s marker: someone writing from that account, a colleague or a monitoring system', async (_what, from) => {
    const { router, tickets } = setup();

    const result = await router.execute(email({ fromAddress: from }));

    expect(result.action).toBe('ticket-created');
    expect(tickets.getAll()).toHaveLength(1);
  });

  it('takes someone who only falls under one of its wildcards: a person of that domain, never the helpdesk', async () => {
    const { router, tickets } = setup();

    const result = await router.execute(email({ fromAddress: 'colleague@desk.acme.example' }));

    expect(result.action).toBe('ticket-created');
    expect(tickets.getAll()).toHaveLength(1);
  });

  it('is rejected when it comes from the From the workspace sender sends with', async () => {
    const { router, senders, tickets } = setup();
    senders.seed(new WorkspaceEmailSender({
      id: 's1', workspaceId: WS, smtpHost: 'relay.acme.example', smtpPort: 587, smtpUser: 'relay', smtpPass: 'p',
      smtpFrom: 'no-reply@acme.example', fromName: 'Acme Helpdesk',
    }));

    const result = await router.execute(email({ fromAddress: 'no-reply@acme.example', sentByHelpdesk: true }));

    expect(result).toEqual({ action: 'rejected', reason: 'own-address' });
    expect(tickets.getAll()).toHaveLength(0);
  });

  it('still takes a team member who answers by email from their own address, also under a wildcard', async () => {
    const { router, users, members, comments } = setup();
    users.seed(person('agent', 'lena@desk.acme.example'));
    members.seed(new WorkspaceMember({ id: 'm-agent', workspaceId: WS, userId: 'agent', role: WorkspaceRole.AGENT }));
    const opened = await router.execute(email());

    const reply = await router.execute(email({
      fromAddress: 'lena@desk.acme.example',
      subject: 'Re: Spam from your network',
      thread: { ticketIds: [opened.ticketId!], commentIds: [] },
      body: 'We blocked the sender.',
    }));

    expect(reply.action).toBe('comment-added');
    expect(comments.getAll()).toHaveLength(1);
  });

  it('a stranger whose address only looks like the mailbox (another domain) is a customer as ever', async () => {
    const { router } = setup();
    const result = await router.execute(email({ fromAddress: 'abuse@isp.example' }));
    expect(result.action).toBe('ticket-created');
  });
});

describe('ownAddressMatch', () => {
  const desk = abuseDesk();
  it('tells exact from wildcard, and the workspace sender by the address in its From', () => {
    expect(ownAddressMatch('abuse@acme.example', [desk])).toBe('exact');
    expect(ownAddressMatch('security@acme.example', [desk])).toBe('exact');
    expect(ownAddressMatch('x@desk.acme.example', [desk])).toBe('wildcard');
    // The address a mailbox sends as, when not its own, is the helpdesk's too
    expect(ownAddressMatch('noreply@acme.example', [desk], null, ['noreply@acme.example'])).toBe('exact');
    expect(ownAddressMatch('NoReply@Acme.example', [desk], null, ['noreply@acme.example'])).toBe('exact');
    expect(ownAddressMatch('help@acme.example', [desk], 'Acme <help@acme.example>')).toBe('exact');
    expect(ownAddressMatch('someone@isp.example', [desk], 'help@acme.example')).toBeNull();
  });

  it('ignores aliases while the mailbox does not take them', () => {
    const plain = abuseDesk();
    plain.addressMode = 'address';
    expect(ownAddressMatch('security@acme.example', [plain])).toBeNull();
  });
});

describe('Telling an email a machine wrote', () => {
  const reason = (headers: string, from = 'someone@isp.example') =>
    automaticEmailReason(readEmailHeaders(`${headers}\r\nSubject: x\r\n\r\nBody\r\nAuto-Submitted: in-the-body`), from);

  it.each([
    ['Auto-Submitted: auto-replied', AutomaticEmailReason.AUTO_SUBMITTED],
    ['Auto-Submitted: auto-generated', AutomaticEmailReason.AUTO_SUBMITTED],
    ['Auto-Submitted: auto-replied; owner-email="a@b.example"', AutomaticEmailReason.AUTO_SUBMITTED],
    ['Precedence: bulk', AutomaticEmailReason.PRECEDENCE],
    ['Precedence: junk', AutomaticEmailReason.PRECEDENCE],
    ['Precedence: list', AutomaticEmailReason.PRECEDENCE],
    ['Precedence: auto_reply', AutomaticEmailReason.PRECEDENCE],
    ['X-Autoreply: yes', AutomaticEmailReason.X_AUTOREPLY],
    ['X-Autorespond: Out of office', AutomaticEmailReason.X_AUTOREPLY],
    ['Return-Path: <>', AutomaticEmailReason.NULL_RETURN_PATH],
  ])('%s', (header, expected) => {
    expect(reason(`From: someone@isp.example\r\n${header}`)).toBe(expected);
  });

  it.each(['MAILER-DAEMON@mx.isp.example', 'postmaster@isp.example'])('a message from %s', (from) => {
    expect(reason(`From: ${from}`, from)).toBe(AutomaticEmailReason.MAIL_SYSTEM);
  });

  it('reads a folded header', () => {
    expect(reason('From: a@isp.example\r\nAuto-Submitted:\r\n auto-replied')).toBe(AutomaticEmailReason.AUTO_SUBMITTED);
  });

  it.each([
    'Auto-Submitted: no',
    'Precedence: normal',
    'Return-Path: <someone@isp.example>',
    '',
  ])('a person wrote it with "%s" (and only the headers count, not the body)', (header) => {
    expect(reason(`From: someone@isp.example${header ? `\r\n${header}` : ''}`)).toBeNull();
  });

  it('the parser says so', async () => {
    const raw = 'From: Out of office <lena@isp.example>\r\nTo: abuse@acme.example\r\nSubject: Away\r\nAuto-Submitted: auto-replied\r\nContent-Type: text/plain\r\n\r\nI am away.';
    const parsed = await new ImapEmailParser().parse({ from: 'lena@isp.example', to: ['abuse@acme.example'], cc: [], subject: 'Away', messageId: '<a@isp.example>' }, raw);
    expect(parsed.automatic).toBe(AutomaticEmailReason.AUTO_SUBMITTED);

    const human = await new ImapEmailParser().parse({ from: 'lena@isp.example', to: ['abuse@acme.example'], cc: [], subject: 'Hi', messageId: '<b@isp.example>' }, raw.replace('Auto-Submitted: auto-replied\r\n', ''));
    expect(human.automatic).toBeNull();
  });

  it('the parser tells an email the helpdesk sent by its marker', async () => {
    const raw = 'From: abuse@acme.example\r\nTo: abuse@acme.example\r\nSubject: Re: x\r\nX-Open-Helpdesk: sent\r\nContent-Type: text/plain\r\n\r\nBody';
    const envelope = { from: 'abuse@acme.example', to: ['abuse@acme.example'], cc: [], subject: 'Re: x', messageId: '<c@acme.example>' };
    expect((await new ImapEmailParser().parse(envelope, raw)).sentByHelpdesk).toBe(true);
    expect((await new ImapEmailParser().parse(envelope, raw.replace('X-Open-Helpdesk: sent\r\n', ''))).sentByHelpdesk).toBe(false);
  });
});

describe('A ticket a machine opened', () => {
  it('is created with every email to the customer side muted, by an automatic sender', async () => {
    const { router, tickets } = setup();

    const result = await router.execute(email({ fromAddress: 'robot@isp.example', automatic: AutomaticEmailReason.AUTO_SUBMITTED }));

    expect(result).toMatchObject({ action: 'ticket-created', automatic: 'auto-submitted' });
    const [ticket] = tickets.getAll();
    expect(ticket.customerNotices.muted).toBe('all');
    expect(ticket.customerNotices.setBy).toMatchObject({ by: 'automatic-sender', label: 'auto-submitted' });
    expect(followsMailbox(ticket.customerNotices)).toBe(false);
  });

  it('stays silent when the mailbox\'s choice is applied to its open tickets', async () => {
    const { router, tickets } = setup();
    await router.execute(email({ fromAddress: 'robot@isp.example', automatic: AutomaticEmailReason.PRECEDENCE }));
    await router.execute(email({ fromAddress: 'person@isp.example', subject: 'From a person' }));

    const changed = await new ApplyMailboxCustomerNoticesToOpenTickets(tickets).execute({
      workspaceId: WS, mailbox: { id: 'mb-abuse', address: 'abuse@acme.example', customerNotices: { muted: [] } },
    });

    expect(changed).toBe(1);
    const robot = tickets.getAll().find((t) => t.name === 'Spam from your network')!;
    expect(robot.customerNotices.muted).toBe('all');
    expect(robot.customerNotices.setBy?.by).toBe('automatic-sender');
  });

  it('a ticket a person opened gets the mailbox\'s choice as before', async () => {
    const { router, tickets } = setup();
    await router.execute(email());
    expect(tickets.getAll()[0].customerNotices.muted).toEqual([]);
  });

  it('a "do not email" rule is named instead, muting everything all the same', () => {
    const notices = new ResolveTicketCustomerNotices().execute({
      rule: { id: 'r1', name: 'Robots' }, automaticSender: 'auto-submitted',
      mailbox: { id: 'mb', address: 'abuse@acme.example', customerNotices: { muted: [TicketCustomerNotice.RECEIVED] } },
    });
    expect(notices).toMatchObject({ muted: 'all', setBy: { by: 'rule', label: 'Robots' } });
  });

  it('a stored automatic-sender choice is read back as it was', () => {
    const at = '2026-11-29T10:00:00.000Z';
    expect(cleanCustomerNotices({ muted: 'all', setBy: { by: 'automatic-sender', label: 'precedence', at } }))
      .toEqual({ muted: 'all', setBy: { by: 'automatic-sender', label: 'precedence', at } });
  });
});

describe('A machine answering an existing ticket (an out-of-office reply, a bounce)', () => {
  it('is added as a comment for the team only, without following it nor counting as the customer answering', async () => {
    const { router, comments, events, recordReply, followTicket } = setup();
    const opened = await router.execute(email({ fromAddress: 'customer@isp.example' }));
    recordReply.execute.mockClear();

    const result = await router.execute(email({
      fromAddress: 'robot@isp.example',
      subject: 'Automatic reply: Spam from your network',
      thread: { ticketIds: [opened.ticketId!], commentIds: [] },
      body: 'I am out of the office.',
      automatic: AutomaticEmailReason.AUTO_SUBMITTED,
    }));

    expect(result).toMatchObject({ action: 'comment-added', ticketId: opened.ticketId, automatic: 'auto-submitted' });
    expect(comments.getAll()).toHaveLength(1);
    expect(recordReply.execute).not.toHaveBeenCalled();
    expect(followTicket.execute).not.toHaveBeenCalled();
    const comment = events.events.find((e) => e.event === 'comment.created')!.data as NewCommentEvent;
    expect(comment.automatic).toBe(true);
  });

  it('a person\'s reply still counts and follows, as before', async () => {
    const { router, events, recordReply, followTicket } = setup();
    const opened = await router.execute(email({ fromAddress: 'customer@isp.example' }));

    await router.execute(email({
      fromAddress: 'colleague@isp.example',
      subject: 'Re: Spam from your network',
      thread: { ticketIds: [opened.ticketId!], commentIds: [] },
      body: 'Same here.',
    }));

    expect(recordReply.execute).toHaveBeenCalledTimes(1);
    expect(followTicket.execute).toHaveBeenCalledTimes(1);
    const comment = events.events.find((e) => e.event === 'comment.created')!.data as NewCommentEvent;
    expect(comment.automatic).toBeUndefined();
  });
});

describe('An email for a workspace suspended while it was being read', () => {
  it('is left for after it is reactivated: not a ticket, and said so, so the poller does not mark it', async () => {
    const { router, tickets, workspaces } = setup();
    await workspaces.suspend(WS, { userId: 'admin', reason: 'Abuse', withOwner: false, at: new Date() });

    expect(await router.execute(email())).toEqual({ action: 'rejected', reason: 'workspace-suspended' });
    expect(tickets.getAll()).toHaveLength(0);
  });

  it('taken quietly after a suspension, a reply tells its event so the customers are not written to', async () => {
    const { router, events, tickets } = setup();
    await router.execute(email());
    const ticket = tickets.getAll()[0];

    await router.execute(email({ subject: `Re: ${ticket.name}`, thread: { ticketIds: [ticket.getId()], commentIds: [] }, withoutCustomerEmails: true }));
    const comment = events.events.find((e) => e.event === 'comment.created');
    expect(comment?.data).toMatchObject({ withoutCustomerEmails: true });
  });
});
