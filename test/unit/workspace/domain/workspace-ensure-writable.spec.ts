import { EnsureWorkspaceWritable } from '../../../../src/workspace/domain/services/workspace-ensure-writable';
import { WorkspaceWriteRefusedError } from '../../../../src/workspace/domain/workspace-write-gate';
import { AccessDeniedError } from '../../../../src/shared/domain/errors';

describe('EnsureWorkspaceWritable', () => {
  const gate = { refusal: async (id: string) => (id === 'held' ? { code: 'READ_ONLY', message: 'Read-only' } : null) };

  it('lets every workspace write when no gate is registered (the core alone)', async () => {
    await expect(new EnsureWorkspaceWritable(null).execute('held')).resolves.toBeUndefined();
  });

  it('refuses with the gate code as a 403-type error, and lets other workspaces write', async () => {
    const ensure = new EnsureWorkspaceWritable(gate);
    const error = await ensure.execute('held').catch((e) => e);
    expect(error).toBeInstanceOf(WorkspaceWriteRefusedError);
    expect(error).toBeInstanceOf(AccessDeniedError);
    expect(error.code).toBe('READ_ONLY');
    await expect(ensure.execute('free')).resolves.toBeUndefined();
  });

  it('never stops a change outside any workspace', async () => {
    await expect(new EnsureWorkspaceWritable(gate).execute(null)).resolves.toBeUndefined();
  });
});

describe('the response to a refused write', () => {
  it('is a 403 with the reason in errorCode, like the guards of the workspace routes', () => {
    const { DomainExceptionFilter } = require('../../../../src/shared/nest/filters/domain-exception.filter');
    let status = 0;
    let body: unknown;
    const response = { status: (s: number) => { status = s; return response; }, json: (b: unknown) => { body = b; } };
    const host = { switchToHttp: () => ({ getResponse: () => response, getRequest: () => ({}) }) };
    new DomainExceptionFilter().catch(new WorkspaceWriteRefusedError('Read-only', 'READ_ONLY'), host as any);
    expect(status).toBe(403);
    expect(body).toEqual({ statusCode: 403, message: 'Read-only', errorCode: 'READ_ONLY' });
  });
});
