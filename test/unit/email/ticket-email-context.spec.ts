import { ResolveTicketEmailLink } from '../../../src/email/domain/ticket-email-link';
import { WorkspaceLinks } from '../../../src/shared/domain/workspace-links';
import { EnsureTicketPortalAccess } from '../../../src/ticket/domain/services/ticket-portal-access-ensure';
import { MockTicketPortalAccessRepository } from '../../mocks/mock-ticket-portal-access.repository';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';
import { ResolveTicketReplyMailbox } from '../../../src/email/domain/services/ticket-reply-mailbox-resolve';
import { WorkspaceRole } from '../../../src/workspace/domain/enums/workspace-role.enum';
import { MailboxType } from '../../../src/mailbox/domain/enums/mailbox-type.enum';

describe('ResolveTicketEmailLink', () => {
  let accesses: MockTicketPortalAccessRepository;
  let resolve: ResolveTicketEmailLink;
  const base = { links: new WorkspaceLinks('https://help.x.com', 'acme', false), ticketId: 'T1', isSystemAdmin: false, portalEnabled: true, autoCreated: false };

  beforeEach(() => {
    accesses = new MockTicketPortalAccessRepository();
    resolve = new ResolveTicketEmailLink(new EnsureTicketPortalAccess(new FakeIdGenerator(), accesses));
  });

  it("sends each customer to the portal through their own link, the same one every time", async () => {
    const reporter = await resolve.execute({ ...base, userId: 'reporter', role: WorkspaceRole.USER });
    const colleague = await resolve.execute({ ...base, userId: 'colleague', role: WorkspaceRole.USER });

    expect(reporter).toMatch(/^https:\/\/help\.x\.com\/portal\/tickets\/[0-9a-f-]{36}$/);
    expect(colleague).toMatch(/\/portal\/tickets\//);
    expect(colleague).not.toBe(reporter);
    expect(await resolve.execute({ ...base, userId: 'reporter', role: WorkspaceRole.USER })).toBe(reporter);
    expect(accesses.all().map((a) => a.userId)).toEqual(['reporter', 'colleague']);
  });

  it('sends the team, system admins and people no longer in the workspace to the dashboard, without a portal link', async () => {
    const dashboard = 'https://help.x.com/dashboard/workspaces/acme/tickets/T1';
    for (const role of [WorkspaceRole.AGENT, WorkspaceRole.SUPERVISOR, WorkspaceRole.ADMIN]) {
      expect(await resolve.execute({ ...base, userId: 'u', role })).toBe(dashboard);
    }
    expect(await resolve.execute({ ...base, userId: 'admin', role: WorkspaceRole.USER, isSystemAdmin: true })).toBe(dashboard);
    expect(await resolve.execute({ ...base, userId: 'gone', role: null })).toBe(dashboard);
    expect(await resolve.execute({ ...base, userId: null, role: WorkspaceRole.USER })).toBe(dashboard);
    expect(accesses.all()).toEqual([]);
  });

  it("on the workspace's own domain, gives the team its page without the slug and the customer the same private link", async () => {
    const own = { ...base, links: new WorkspaceLinks('https://helpdesk.acme.com', 'acme', true) };
    expect(await resolve.execute({ ...own, userId: 'agent', role: WorkspaceRole.AGENT })).toBe('https://helpdesk.acme.com/tickets/T1');
    expect(await resolve.execute({ ...own, userId: 'reporter', role: WorkspaceRole.USER })).toMatch(/^https:\/\/helpdesk\.acme\.com\/portal\/tickets\/[0-9a-f-]{36}$/);
  });

  describe('with the portal closed', () => {
    const closed = { ...base, portalEnabled: false };
    const dashboard = 'https://help.x.com/dashboard/workspaces/acme/tickets/T1';

    it('sends a customer with an account to the dashboard, where they sign in', async () => {
      expect(await resolve.execute({ ...closed, userId: 'invited', role: WorkspaceRole.USER })).toBe(dashboard);
    });

    it('gives someone who only ever wrote in no link at all: they reply to the email', async () => {
      expect(await resolve.execute({ ...closed, userId: 'emailed', role: WorkspaceRole.USER, autoCreated: true })).toBeNull();
    });

    it('changes nothing for the team, and creates no portal link for anyone', async () => {
      expect(await resolve.execute({ ...closed, userId: 'agent', role: WorkspaceRole.AGENT, autoCreated: true })).toBe(dashboard);
      expect(accesses.all()).toEqual([]);
    });
  });
});

describe('ResolveTicketReplyMailbox', () => {
  const mailbox = (id: string, isActive: boolean, type = MailboxType.IMAP, workspaceId = 'ws') => ({ id, address: `${id}@x.com`, isActive, type, workspaceId, getId: () => id }) as any;
  const repo = (byId: Record<string, any>, all: any[]) => ({
    findById: async (id: string) => byId[id] ?? null,
    findAllByWorkspaceId: async () => all,
  }) as any;

  it("uses the ticket's own mailbox", async () => {
    const own = mailbox('own', true);
    expect(await new ResolveTicketReplyMailbox(repo({ own }, [own, mailbox('other', true)])).execute({ ticketMailboxId: 'own', workspaceId: 'ws' })).toBe(own);
  });

  it('falls back to an active mailbox of the workspace', async () => {
    const imap = mailbox('imap', true);
    const resolve = new ResolveTicketReplyMailbox(repo({ old: mailbox('old', false) }, [mailbox('off', false), imap]));
    expect(await resolve.execute({ ticketMailboxId: null, workspaceId: 'ws' })).toBe(imap);
  });

  it("keeps the ticket's own mailbox while it is paused: pausing only stops reading", async () => {
    const paused = mailbox('paused', false);
    expect(await new ResolveTicketReplyMailbox(repo({ paused }, [paused, mailbox('imap', true)])).execute({ ticketMailboxId: 'paused', workspaceId: 'ws' })).toBe(paused);
  });

  it('never uses a mailbox of another workspace, nor one deleted', async () => {
    const imap = mailbox('imap', true);
    const resolve = new ResolveTicketReplyMailbox(repo({ foreign: mailbox('foreign', true, MailboxType.IMAP, 'other') }, [imap]));
    expect(await resolve.execute({ ticketMailboxId: 'foreign', workspaceId: 'ws' })).toBe(imap);
    expect(await resolve.execute({ ticketMailboxId: 'gone', workspaceId: 'ws' })).toBe(imap);
  });

  it('is always the same mailbox, the oldest active one, whatever order the database lists them in', async () => {
    const older = mailbox('01A', true);
    const newer = mailbox('01B', true);
    expect(await new ResolveTicketReplyMailbox(repo({}, [newer, older])).execute({ workspaceId: 'ws' })).toBe(older);
    expect(await new ResolveTicketReplyMailbox(repo({}, [older, newer])).execute({ workspaceId: 'ws' })).toBe(older);
  });

  it('for a ticket without a mailbox, is the one the workspace sender is linked to: replies go where the email came from', async () => {
    const older = mailbox('01A', true);
    const linked = mailbox('01B', true);
    const senders = { findByWorkspaceId: async () => ({ mailboxId: '01B' }) } as any;
    expect(await new ResolveTicketReplyMailbox(repo({}, [older, linked]), senders).execute({ workspaceId: 'ws' })).toBe(linked);
  });

  it("keeps the ticket's own mailbox over the linked one, and skips a linked one that is not active", async () => {
    const own = mailbox('own', true);
    const older = mailbox('01A', true);
    const senders = { findByWorkspaceId: async () => ({ mailboxId: '01B' }) } as any;
    expect(await new ResolveTicketReplyMailbox(repo({ own }, [own, older]), senders).execute({ ticketMailboxId: 'own', workspaceId: 'ws' })).toBe(own);
    expect(await new ResolveTicketReplyMailbox(repo({}, [older, mailbox('01B', false)]), senders).execute({ workspaceId: 'ws' })).toBe(older);
  });

  it('is null when the workspace reads no mailbox', async () => {
    expect(await new ResolveTicketReplyMailbox(repo({}, [mailbox('off', false)])).execute({ workspaceId: 'ws' })).toBeNull();
  });
});
