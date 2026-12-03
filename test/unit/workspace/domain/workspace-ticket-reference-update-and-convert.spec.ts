import { UpdateAndConvertTicketReferences } from '../../../../src/workspace/domain/services/workspace-ticket-reference-update-and-convert';
import { applyTicketReferenceChanges } from '../../../../src/workspace/domain/services/workspace-ticket-reference-update';
import { TicketReferenceRewriter } from '../../../../src/workspace/domain/ticket-reference-rewriter';
import { Workspace } from '../../../../src/workspace/domain/entities/workspace';
import { WorkspaceTicketReference } from '../../../../src/workspace/domain/entities/workspace-ticket-reference';
import { WorkspaceTicketReferenceRepository } from '../../../../src/workspace/domain/repositories/workspace-ticket-reference.repository';
import { DomainValidationError } from '../../../../src/shared/domain/errors';
import { MockWorkspaceRepository } from '../../../mocks/mock-workspace.repository';

class InMemoryReferences implements WorkspaceTicketReferenceRepository {
  rows = new Map<string, WorkspaceTicketReference>();
  async findByWorkspaceId(workspaceId: string) { return this.rows.get(workspaceId) ?? null; }
  async save(reference: WorkspaceTicketReference) { this.rows.set(reference.workspaceId, reference); }
}

/** Saves and rewrites together, as the SQL one does in a transaction; can be told to fail. */
class TransactionalRewriter implements TicketReferenceRewriter {
  saved: WorkspaceTicketReference[] = [];
  fail = false;
  constructor(private readonly references: InMemoryReferences) {}
  async rewriteAll() { return 0; }
  async countDiffering() { return 0; }
  async saveFormatAndRewriteAll(settings: WorkspaceTicketReference) {
    if (this.fail) throw new Error('rewrite failed');
    this.saved.push(settings);
    await this.references.save(settings);
    return 14;
  }
}

describe('UpdateAndConvertTicketReferences', () => {
  let references: InMemoryReferences;
  let rewriter: TransactionalRewriter;
  let service: UpdateAndConvertTicketReferences;

  beforeEach(() => {
    const workspaces = new MockWorkspaceRepository();
    workspaces.seed(new Workspace({ id: 'ws-1', name: 'Acme Support', slug: 'acme', description: '' }));
    references = new InMemoryReferences();
    rewriter = new TransactionalRewriter(references);
    service = new UpdateAndConvertTicketReferences(workspaces, references, rewriter);
  });

  it('saves the new format and rewrites every ticket in it at once', async () => {
    const result = await service.execute({ workspaceId: 'ws-1', confirmName: 'acme support', includeOrganization: true });

    expect(result.converted).toBe(14);
    expect(result.before).toEqual({ style: 'sequential', prefix: 'TK', includeOrganization: false });
    expect(result.after).toEqual({ style: 'sequential', prefix: 'TK', includeOrganization: true });
    expect(references.rows.get('ws-1')?.includeOrganization).toBe(true);
  });

  it('keeps the key of the random references when they were already on', async () => {
    references.rows.set('ws-1', new WorkspaceTicketReference({ workspaceId: 'ws-1', style: 'random', prefix: 'TK', secret: 'kept' }));
    await service.execute({ workspaceId: 'ws-1', confirmName: 'Acme Support', includeOrganization: true });
    expect(rewriter.saved[0].secret).toBe('kept');
  });

  it('changes nothing without the workspace name or with a change the settings refuse', async () => {
    await expect(service.execute({ workspaceId: 'ws-1', confirmName: 'Acme', includeOrganization: true })).rejects.toThrow(DomainValidationError);
    await expect(service.execute({ workspaceId: 'ws-1', confirmName: 'Acme Support', prefix: '!!' })).rejects.toThrow(DomainValidationError);
    expect(rewriter.saved).toHaveLength(0);
    expect(references.rows.size).toBe(0);
  });

  it('leaves the saved format as it was when the rewrite fails', async () => {
    references.rows.set('ws-1', new WorkspaceTicketReference({ workspaceId: 'ws-1', prefix: 'OLD' }));
    rewriter.fail = true;
    await expect(service.execute({ workspaceId: 'ws-1', confirmName: 'Acme Support', prefix: 'NEW' })).rejects.toThrow('rewrite failed');
    expect(references.rows.get('ws-1')?.prefix).toBe('OLD');
  });
});

describe('applyTicketReferenceChanges', () => {
  it('returns new settings and leaves the current ones untouched', () => {
    const current = new WorkspaceTicketReference({ workspaceId: 'ws-1', prefix: 'TK' });
    const next = applyTicketReferenceChanges('ws-1', current, { prefix: 'acme', style: 'random' });
    expect([next.prefix, next.style, !!next.secret]).toEqual(['ACME', 'random', true]);
    expect([current.prefix, current.style, current.secret]).toEqual(['TK', 'sequential', null]);
  });
});
