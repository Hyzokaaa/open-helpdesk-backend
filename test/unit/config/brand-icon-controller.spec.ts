import { EVERY_FEATURE } from '../../helpers/workspace-features';
import { NotFoundException } from '@nestjs/common';
import { Writable } from 'stream';
import { BrandIconController } from '../../../src/config/infrastructure/nest/controllers/brand-icon.controller';
import { SystemBranding } from '../../../src/config/domain/entities/system-branding';
import { Workspace } from '../../../src/workspace/domain/entities/workspace';
import { MockWorkspaceRepository } from '../../mocks/mock-workspace.repository';
import { FakeS3Storage } from '../../mocks/fake-s3-storage';

/** An express Response enough for a piped file: its headers and the bytes written. */
class CapturedResponse extends Writable {
  headers: Record<string, string> = {};
  body = Buffer.alloc(0);
  setHeader(name: string, value: string) { this.headers[name.toLowerCase()] = value; }
  _write(chunk: Buffer, _encoding: string, done: () => void) { this.body = Buffer.concat([this.body, chunk]); done(); }
}

describe('Serving the brand icon at an address that does not expire', () => {
  let storage: FakeS3Storage;
  let workspaces: MockWorkspaceRepository;
  let system: SystemBranding | null;
  let controller: BrandIconController;

  const serve = async (host?: string) => {
    const res = new CapturedResponse();
    await controller.icon(host, res as any);
    await new Promise((resolve) => res.on('finish', resolve));
    return res;
  };

  beforeEach(async () => {
    storage = new FakeS3Storage();
    workspaces = new MockWorkspaceRepository();
    system = new SystemBranding({ id: 's', appName: null, appSubtitle: null, logo: null, icon: 'system/branding/icon.png' });
    await storage.upload(Buffer.from('system-png'), 'system/branding/icon.png', 'image/png');
    controller = new BrandIconController(workspaces as any, { find: async () => system } as any, storage, EVERY_FEATURE);
  });

  it("sends the installation's icon, cached for a while and never sniffed", async () => {
    const res = await serve();
    expect(res.body.toString()).toBe('system-png');
    expect(res.headers).toMatchObject({ 'content-type': 'image/png', 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=3600' });
  });

  it("sends a custom domain's own SVG icon inside a sandbox", async () => {
    await workspaces.create(new Workspace({ id: 'ws-1', name: 'Acme', slug: 'acme', description: '', customDomain: 'help.acme.com', customDomainVerified: true, icon: 'workspaces/ws-1/icon.svg' }));
    await storage.upload(Buffer.from('<svg/>'), 'workspaces/ws-1/icon.svg', 'image/svg+xml');
    const res = await serve('help.acme.com');
    expect(res.body.toString()).toBe('<svg/>');
    expect(res.headers['content-type']).toBe('image/svg+xml');
    expect(res.headers['content-security-policy']).toContain('sandbox');
  });

  it('answers 404 when there is no icon, or its file is gone', async () => {
    system = null;
    await expect(serve()).rejects.toBeInstanceOf(NotFoundException);
    system = new SystemBranding({ id: 's', appName: null, appSubtitle: null, logo: null, icon: 'system/branding/missing.png' });
    await expect(serve()).rejects.toBeInstanceOf(NotFoundException);
  });
});
