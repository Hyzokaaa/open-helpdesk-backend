import { WorkspaceLinks } from '../../../src/shared/domain/workspace-links';

describe('The links of a workspace in its emails and notices', () => {
  const main = new WorkspaceLinks('https://app.example.com', 'acme', false);
  const own = new WorkspaceLinks('https://helpdesk.acme.com', 'acme', true);

  it('carry the slug on the installation\'s address', () => {
    expect(main.team('tickets/1')).toBe('https://app.example.com/dashboard/workspaces/acme/tickets/1');
    expect(main.portalTicket('tok')).toBe('https://app.example.com/portal/tickets/tok');
    expect(main.page('/dashboard/workspaces/acme/members?joined=u1')).toBe('https://app.example.com/dashboard/workspaces/acme/members?joined=u1');
  });

  it('drop it on the workspace\'s own domain, with every page at the root but the private ticket link', () => {
    expect(own.team('tickets/1')).toBe('https://helpdesk.acme.com/tickets/1');
    expect(own.portalTicket('tok')).toBe('https://helpdesk.acme.com/portal/tickets/tok');
    expect(own.page('/dashboard/workspaces/acme/members?joined=u1')).toBe('https://helpdesk.acme.com/members?joined=u1');
    expect(own.page('/dashboard/workspaces/acme')).toBe('https://helpdesk.acme.com/tickets');
    expect(own.page('/dashboard/workspaces/acme?x=1')).toBe('https://helpdesk.acme.com/tickets?x=1');
    expect(own.page('/portal/acme/kb')).toBe('https://helpdesk.acme.com/kb');
  });

  it('leave alone what is not this workspace\'s: another one, or the person\'s own pages', () => {
    expect(own.page('/dashboard/workspaces/acme-two/tickets')).toBe('https://helpdesk.acme.com/dashboard/workspaces/acme-two/tickets');
    expect(own.page('/dashboard/settings/notifications')).toBe('https://helpdesk.acme.com/dashboard/settings/notifications');
  });
});
