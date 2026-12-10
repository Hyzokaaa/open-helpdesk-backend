import { SetCustomDomain } from '../../../../src/workspace/domain/services/workspace-set-custom-domain';
import { Workspace } from '../../../../src/workspace/domain/entities/workspace';
import { AccessDeniedError, DomainValidationError } from '../../../../src/shared/domain/errors';
import { MockWorkspaceRepository } from '../../../mocks/mock-workspace.repository';

describe('SetCustomDomain', () => {
  let repository: MockWorkspaceRepository;
  let service: SetCustomDomain;

  beforeEach(async () => {
    repository = new MockWorkspaceRepository();
    service = new SetCustomDomain(repository, 'app.example.com');
    await repository.create(new Workspace({
      id: 'ws-acme', name: 'Acme', slug: 'acme', description: '',
      customDomain: 'support.acme.com', customDomainVerified: true,
    }));
    await repository.create(new Workspace({ id: 'ws-other', name: 'Other', slug: 'other', description: '' }));
  });

  async function verifiedSlugsOn(domain: string): Promise<string[]> {
    return (await repository.findByCustomDomain(domain)).filter((w) => w.customDomainVerified).map((w) => w.slug);
  }

  it('does not let a workspace attach itself, verified, to a domain it has not proven it controls', async () => {
    await expect(
      service.execute({ workspaceId: 'ws-other', domain: 'support.acme.com', autoVerify: true, isSystemAdmin: false }),
    ).rejects.toThrow(AccessDeniedError);

    expect(await verifiedSlugsOn('support.acme.com')).toEqual(['acme']);
  });

  it('leaves a domain pending with its own DNS token when it is set without skipping verification', async () => {
    const workspace = await service.execute({ workspaceId: 'ws-other', domain: 'Help.Other.com' });

    expect(workspace.customDomain).toBe('help.other.com');
    expect(workspace.customDomainVerified).toBe(false);
    expect(workspace.domainVerificationToken).toMatch(/^oh-verify=[0-9a-f]{32}$/);
  });

  it('keeps one domain for one workspace: a domain another proved its own is refused, even to a system admin', async () => {
    await expect(service.execute({ workspaceId: 'ws-other', domain: 'support.acme.com' })).rejects.toThrow(DomainValidationError);
    await expect(service.execute({ workspaceId: 'ws-other', domain: 'support.acme.com', autoVerify: true, isSystemAdmin: true })).rejects.toThrow('already used by another workspace');
    expect(await verifiedSlugsOn('support.acme.com')).toEqual(['acme']);
    // Its own workspace may set it again
    expect((await service.execute({ workspaceId: 'ws-acme', domain: 'support.acme.com' })).customDomain).toBe('support.acme.com');
  });

  it('lets a workspace claim a domain whose holder lost it (in the bin, or no longer pointing here)', async () => {
    const acme = (await repository.findById('ws-acme'))!;
    acme.customDomainCheckFailures = 3;
    await repository.update(acme);
    const other = await service.execute({ workspaceId: 'ws-other', domain: 'support.acme.com' });
    expect(other.customDomain).toBe('support.acme.com');
    expect(other.customDomainVerified).toBe(false);
    // Only proving it (or a system admin's verified claim) takes it from the holder
    expect(await verifiedSlugsOn('support.acme.com')).toEqual(['acme']);
    await service.execute({ workspaceId: 'ws-other', domain: 'support.acme.com', autoVerify: true, isSystemAdmin: true });
    expect(await verifiedSlugsOn('support.acme.com')).toEqual(['other']);
  });

  it('lets an unproven claim block nobody: the one that proves the domain keeps it', async () => {
    await service.execute({ workspaceId: 'ws-other', domain: 'help.shared.com' });
    await repository.create(new Workspace({ id: 'ws-third', name: 'Third', slug: 'third', description: '' }));
    const third = await service.execute({ workspaceId: 'ws-third', domain: 'help.shared.com' });
    expect(third.customDomain).toBe('help.shared.com');
  });

  it('lets a system admin mark a domain verified without the DNS proof', async () => {
    const workspace = await service.execute({ workspaceId: 'ws-other', domain: 'help.other.com', autoVerify: true, isSystemAdmin: true });

    expect(workspace.customDomainVerified).toBe(true);
    expect(workspace.domainVerificationToken).toBeNull();
  });

  it('lets a workspace admin remove its domain', async () => {
    const workspace = await service.execute({ workspaceId: 'ws-acme', domain: null });

    expect(workspace.customDomain).toBeNull();
    expect(workspace.customDomainVerified).toBe(false);
  });
});
