import { EVERY_FEATURE } from '../../helpers/workspace-features';
import { FindBrandIcon } from '../../../src/config/domain/services/brand-icon-find';
import { SystemBranding } from '../../../src/config/domain/entities/system-branding';
import { SystemBrandingRepository } from '../../../src/config/domain/repositories/system-branding.repository';
import { Workspace } from '../../../src/workspace/domain/entities/workspace';
import { MockWorkspaceRepository } from '../../mocks/mock-workspace.repository';

class MemorySystemBranding implements SystemBrandingRepository {
  branding: SystemBranding | null = null;
  async find() { return this.branding; }
  async save(branding: SystemBranding) { this.branding = branding; }
}

describe('Finding the icon an address shows', () => {
  let workspaces: MockWorkspaceRepository;
  let system: MemorySystemBranding;
  const find = (host: string | null) => new FindBrandIcon(workspaces, system, EVERY_FEATURE).execute(host);
  const workspace = (props: Partial<ConstructorParameters<typeof Workspace>[0]>) =>
    workspaces.create(new Workspace({ id: `ws-${props.slug}`, name: 'Acme', slug: 'acme', description: '', customDomain: 'help.acme.com', customDomainVerified: true, ...props }));

  beforeEach(() => {
    workspaces = new MockWorkspaceRepository();
    system = new MemorySystemBranding();
    system.branding = new SystemBranding({ id: 's', appName: null, appSubtitle: null, logo: null, icon: 'system/branding/icon.png' });
  });

  it("shows the workspace's own icon on its custom domain", async () => {
    await workspace({ slug: 'acme', icon: 'workspaces/ws-acme/icon.svg' });
    expect(await find('Help.Acme.com')).toBe('workspaces/ws-acme/icon.svg');
  });

  it("shows the installation's icon anywhere else, and where the workspace has none", async () => {
    await workspace({ slug: 'acme', appName: 'Acme Desk' });
    expect(await find('help.acme.com')).toBe('system/branding/icon.png');
    expect(await find('helpdesk.example.org')).toBe('system/branding/icon.png');
    expect(await find(null)).toBe('system/branding/icon.png');
  });

  it('ignores a domain that is not verified yet', async () => {
    await workspace({ slug: 'acme', icon: 'workspaces/ws-acme/icon.png', customDomainVerified: false });
    expect(await find('help.acme.com')).toBe('system/branding/icon.png');
  });

  it('takes the first workspace with branding of its own, like the web app', async () => {
    await workspace({ slug: 'plain' });
    await workspace({ slug: 'branded', logo: 'workspaces/ws-branded/logo.png', icon: 'workspaces/ws-branded/icon.png' });
    expect(await find('help.acme.com')).toBe('workspaces/ws-branded/icon.png');
  });

  it('finds nothing when neither has an icon', async () => {
    system.branding = null;
    expect(await find('help.acme.com')).toBeNull();
  });
});
