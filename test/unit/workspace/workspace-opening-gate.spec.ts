import { HttpStatus } from '@nestjs/common';
import { Account } from '../../../src/account/domain/entities/account';
import { FindOrCreateOwnerAccount } from '../../../src/account/domain/services/account-find-or-create-for-owner';
import { CreateAuditLogEntry } from '../../../src/audit-log/domain/services/audit-log-create';
import { AccessDeniedError, EntityNotFoundError } from '../../../src/shared/domain/errors';
import { DomainExceptionFilter } from '../../../src/shared/nest/filters/domain-exception.filter';
import { CreateWorkspaceCommand } from '../../../src/workspace/application/commands/create-workspace.command';
import { Workspace } from '../../../src/workspace/domain/entities/workspace';
import { AddWorkspaceMember } from '../../../src/workspace/domain/services/workspace-add-member';
import { CreateWorkspace } from '../../../src/workspace/domain/services/workspace-create';
import { ResolveWorkspaceCreationPolicy } from '../../../src/workspace/domain/services/workspace-creation-policy-resolve';
import { EnsureCanCreateWorkspace } from '../../../src/workspace/domain/services/workspace-ensure-can-create';
import { EnsureWorkspaceOwner } from '../../../src/workspace/domain/services/workspace-ensure-owner';
import { RestoreWorkspace } from '../../../src/workspace/domain/services/workspace-restore';
import {
  WorkspaceOpening, WorkspaceOpeningConfirmationError, WorkspaceOpeningGate, WorkspaceOpeningRefusedError,
} from '../../../src/workspace/domain/workspace-opening-gate';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';
import { MockAccountRepository } from '../../mocks/mock-account.repository';
import { MockUserRepository } from '../../mocks/mock-user.repository';
import { MockWorkspaceMemberRepository } from '../../mocks/mock-workspace-member.repository';
import { MockWorkspaceRepository } from '../../mocks/mock-workspace.repository';

class RecordingGate implements WorkspaceOpeningGate {
  asked: WorkspaceOpening[] = [];
  refusal: Error | null = null;
  async open<T>(opening: WorkspaceOpening, run: () => Promise<T>): Promise<T> {
    this.asked.push(opening);
    if (this.refusal) throw this.refusal;
    return run();
  }
}

describe('workspace opening gate', () => {
  let workspaces: MockWorkspaceRepository;
  let accounts: MockAccountRepository;
  let gate: RecordingGate;

  beforeEach(async () => {
    workspaces = new MockWorkspaceRepository();
    accounts = new MockAccountRepository();
    gate = new RecordingGate();
    await accounts.create(new Account({ id: 'acc-1', ownerId: 'owner', name: 'Owner' }));
    workspaces.seed(new Workspace({ id: 'ws-1', name: 'Acme', slug: 'acme', description: '', accountId: 'acc-1' }));
    await workspaces.softDelete('ws-1', 'owner', new Date('2099-01-01'));
  });

  const create = (userId: string, selfService = true, confirmation?: unknown) => {
    const ids = new FakeIdGenerator();
    return new CreateWorkspaceCommand(
      new CreateWorkspace(ids, workspaces),
      new EnsureCanCreateWorkspace(new ResolveWorkspaceCreationPolicy({ find: async () => null, save: async () => {} }, selfService)),
      new AddWorkspaceMember(ids, new MockWorkspaceMemberRepository()),
      new CreateAuditLogEntry(ids, { create: async () => {} } as any),
      undefined, undefined, new FindOrCreateOwnerAccount(ids, accounts), undefined, gate,
    ).execute({ name: 'New one', description: '', creatorUserId: userId, creatorIsSystemAdmin: false, creatorFirstName: 'Ana', confirmation });
  };
  const restore = (userId: string, isSystemAdmin = false) =>
    new RestoreWorkspace(workspaces, new EnsureWorkspaceOwner(accounts), accounts, new MockUserRepository(), gate)
      .execute({ workspaceId: 'ws-1', userId, isSystemAdmin, confirmation: { agreed: 1 } });

  it('is asked with whoever would own the new workspace, and what they agreed to', async () => {
    await create('owner', true, { agreed: 1 });
    expect(gate.asked).toEqual([{ kind: 'create', workspaceId: null, name: 'New one', ownerId: 'owner', userId: 'owner', isSystemAdmin: false, confirmation: { agreed: 1 } }]);
  });

  it('creates nothing when it refuses, not even an account', async () => {
    gate.refusal = new WorkspaceOpeningRefusedError('no', 'LIMIT');
    await expect(create('someone-new')).rejects.toBe(gate.refusal);
    expect(await accounts.findByOwnerId('someone-new')).toBeNull();
    expect(await workspaces.findAll()).toHaveLength(0);
  });

  it('is not asked for someone who may not create workspaces at all', async () => {
    await expect(create('owner', false)).rejects.toThrow(AccessDeniedError);
    expect(gate.asked).toHaveLength(0);
  });

  it('is asked with the owner of the deleted workspace, also when a system administrator restores it', async () => {
    await restore('root', true);
    expect(gate.asked[0]).toMatchObject({ kind: 'restore', workspaceId: 'ws-1', name: 'Acme', ownerId: 'owner', userId: 'root', isSystemAdmin: true });
    expect(await workspaces.findById('ws-1')).not.toBeNull();
  });

  it('tells nothing to whoever may not restore it', async () => {
    gate.refusal = new WorkspaceOpeningConfirmationError('agree', { amount: 1 });
    await expect(restore('stranger')).rejects.toThrow(AccessDeniedError);
    expect(gate.asked).toHaveLength(0);
  });

  it('restores nothing when it refuses, and once when asked twice', async () => {
    gate.refusal = new WorkspaceOpeningRefusedError('no', 'LIMIT');
    await expect(restore('owner')).rejects.toBe(gate.refusal);
    expect(await workspaces.findDeletedById('ws-1')).not.toBeNull();

    gate.refusal = null;
    // The second one waited for the first inside the gate
    const run = gate.open.bind(gate);
    gate.open = async (opening, action) => { await workspaces.restore('ws-1'); return run(opening, action); };
    await expect(restore('owner')).rejects.toThrow(EntityNotFoundError);
  });

  describe('its answers', () => {
    const answer = (error: any) => {
      let sent: any;
      const response = { status: (code: number) => ({ json: (body: unknown) => { sent = { code, body }; } }) };
      new DomainExceptionFilter().catch(error, { switchToHttp: () => ({ getResponse: () => response, getRequest: () => ({}) }) } as any);
      return sent;
    };

    it('are a 403 with the reason, or a 409 with what to agree to', () => {
      expect(answer(new WorkspaceOpeningRefusedError('no', 'LIMIT')))
        .toEqual({ code: HttpStatus.FORBIDDEN, body: { statusCode: 403, message: 'no', errorCode: 'LIMIT' } });
      expect(answer(new WorkspaceOpeningConfirmationError('agree', { amount: 645 })))
        .toEqual({ code: HttpStatus.CONFLICT, body: { statusCode: 409, message: 'agree', errorCode: 'WORKSPACE_CONFIRMATION_REQUIRED', details: { amount: 645 } } });
    });
  });
});
