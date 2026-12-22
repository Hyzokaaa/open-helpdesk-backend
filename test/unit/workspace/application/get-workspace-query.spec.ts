import { AccessDeniedError, EntityNotFoundError } from '../../../../src/shared/domain/errors';
import { GetWorkspaceQuery } from '../../../../src/workspace/application/queries/get-workspace.query';
import { EnsureWorkspacePermission } from '../../../../src/workspace/domain/services/workspace-ensure-permission';
import { Workspace } from '../../../../src/workspace/domain/entities/workspace';
import { WorkspaceMember } from '../../../../src/workspace/domain/entities/workspace-member';
import { WorkspaceRole } from '../../../../src/workspace/domain/enums/workspace-role.enum';
import { MockWorkspaceRepository } from '../../../mocks/mock-workspace.repository';
import { MockWorkspaceMemberRepository } from '../../../mocks/mock-workspace-member.repository';
import { MockWorkspaceEmailSenderRepository } from '../../../mocks/mock-workspace-email-sender.repository';
import { WorkspaceEmailSender } from '../../../../src/workspace/domain/entities/workspace-email-sender';

describe('GET /workspaces/:slug (GetWorkspaceQuery)', () => {
  let query: GetWorkspaceQuery;

  beforeEach(() => {
    const workspaces = new MockWorkspaceRepository();
    workspaces.seed(new Workspace({
      id: 'ws-1', name: 'Acme', slug: 'acme', description: '',
      customDomain: 'help.acme.test', domainVerificationToken: 'secret-token',
    }));
    const members = new MockWorkspaceMemberRepository();
    members.seed(new WorkspaceMember({ id: 'm-1', workspaceId: 'ws-1', userId: 'member', role: WorkspaceRole.USER }));
    members.seed(new WorkspaceMember({ id: 'm-2', workspaceId: 'ws-1', userId: 'agent', role: WorkspaceRole.AGENT }));
    members.seed(new WorkspaceMember({ id: 'm-3', workspaceId: 'ws-1', userId: 'admin', role: WorkspaceRole.ADMIN }));
    members.seed(new WorkspaceMember({ id: 'm-4', workspaceId: 'ws-2', userId: 'elsewhere', role: WorkspaceRole.AGENT }));
    query = new GetWorkspaceQuery(workspaces, new EnsureWorkspacePermission(members), undefined, undefined, undefined, members);
  });

  it('does not reveal a workspace\'s settings to an authenticated user who is not a member', async () => {
    await expect(
      query.execute({ slug: 'acme', userId: 'outsider', isSystemAdmin: false }),
    ).rejects.toThrow(AccessDeniedError);
  });

  it('answers a member of any role', async () => {
    const result = await query.execute({ slug: 'acme', userId: 'member', isSystemAdmin: false });
    expect(result.slug).toBe('acme');
  });

  it('answers a system admin who is not a member', async () => {
    const result = await query.execute({ slug: 'acme', userId: 'sys', isSystemAdmin: true });
    expect(result.id).toBe('ws-1');
  });

  it('counts the members in each role for whoever may see the members', async () => {
    const result = await query.execute({ slug: 'acme', userId: 'agent', isSystemAdmin: false });
    expect(result.memberCounts).toEqual({ admin: 1, supervisor: 0, agent: 1, user: 1 });
  });

  it('does not count them for a customer', async () => {
    const result = await query.execute({ slug: 'acme', userId: 'member', isSystemAdmin: false });
    expect(result.memberCounts).toBeNull();
  });

  it('still answers not-found for an unknown slug', async () => {
    await expect(
      query.execute({ slug: 'nope', userId: 'member', isSystemAdmin: false }),
    ).rejects.toThrow(EntityNotFoundError);
  });

  it('tells any member whether it sends email from its own sender, without its settings', async () => {
    const workspaces = new MockWorkspaceRepository();
    workspaces.seed(new Workspace({ id: 'ws-1', name: 'Acme', slug: 'acme', description: '' }));
    const members = new MockWorkspaceMemberRepository();
    members.seed(new WorkspaceMember({ id: 'm-1', workspaceId: 'ws-1', userId: 'sup', role: WorkspaceRole.SUPERVISOR }));
    const senders = new MockWorkspaceEmailSenderRepository();
    const withSenders = new GetWorkspaceQuery(workspaces, new EnsureWorkspacePermission(members), undefined, undefined, undefined, members, senders);
    expect((await withSenders.execute({ slug: 'acme', userId: 'sup', isSystemAdmin: false })).hasEmailSender).toBe(false);
    await senders.create(new WorkspaceEmailSender({ id: 's', workspaceId: 'ws-1', smtpHost: 'smtp.acme.test', smtpPort: 587, smtpUser: 'u', smtpPass: 'secret', smtpFrom: 'help@acme.test', mailboxId: null } as any));
    const result = await withSenders.execute({ slug: 'acme', userId: 'sup', isSystemAdmin: false });
    expect(result.hasEmailSender).toBe(true);
    expect(JSON.stringify(result)).not.toContain('secret');
  });
});
