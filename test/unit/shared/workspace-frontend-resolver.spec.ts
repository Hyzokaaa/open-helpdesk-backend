import { EVERY_FEATURE } from '../../helpers/workspace-features';
import { WorkspaceFrontendResolver } from '../../../src/shared/infrastructure/workspace-frontend-resolver';
import { Workspace } from '../../../src/workspace/domain/entities/workspace';
import { MockWorkspaceRepository } from '../../mocks/mock-workspace.repository';

describe('Where the links of a workspace start', () => {
  const setup = (domain: { customDomain?: string | null; customDomainVerified?: boolean; customDomainCheckFailures?: number }) => {
    const workspaces = new MockWorkspaceRepository();
    workspaces.seed(new Workspace({ id: 'ws-1', name: 'Acme', slug: 'acme', description: '', ...domain } as any));
    const config = { get: () => 'https://app.example.com' } as any;
    return new WorkspaceFrontendResolver(workspaces as any, config, EVERY_FEATURE);
  };

  it('is its own domain while verified and pointing here, with short links', async () => {
    const resolver = setup({ customDomain: 'help.acme.com', customDomainVerified: true });
    expect(await resolver.resolve('ws-1')).toBe('https://help.acme.com');
    expect((await resolver.links('ws-1', 'acme')).team('tickets/1')).toBe('https://help.acme.com/tickets/1');
    expect(await resolver.pageUrl('ws-1', '/dashboard/workspaces/acme/members')).toBe('https://help.acme.com/members');
  });

  it('is the installation\'s address while the domain is down (distrusted), unverified, or there is none', async () => {
    const down = setup({ customDomain: 'help.acme.com', customDomainVerified: true, customDomainCheckFailures: 3 });
    expect(await down.resolve('ws-1')).toBe('https://app.example.com');
    expect((await down.links('ws-1', 'acme')).team('tickets/1')).toBe('https://app.example.com/dashboard/workspaces/acme/tickets/1');
    expect(await setup({ customDomain: 'help.acme.com', customDomainVerified: false }).resolve('ws-1')).toBe('https://app.example.com');
    expect(await setup({}).resolve('ws-1')).toBe('https://app.example.com');
    expect(await setup({}).pageUrl(null, '/dashboard/admin/updates')).toBe('https://app.example.com/dashboard/admin/updates');
  });
});
