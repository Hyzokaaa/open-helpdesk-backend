import { WorkspaceWriteGate, WorkspaceWriteRefusedError } from '../workspace-write-gate';

/**
 * Stops a change to a workspace's data when the installation's write gate refuses it. Without a gate
 * (the core alone) every workspace may write; a change outside any workspace (null) is never stopped.
 */
export class EnsureWorkspaceWritable {
  constructor(private readonly gate: WorkspaceWriteGate | null) {}

  async execute(workspaceId: string | null): Promise<void> {
    if (!this.gate || !workspaceId) return;
    const refusal = await this.gate.refusal(workspaceId);
    if (refusal) throw new WorkspaceWriteRefusedError(refusal.message, refusal.code);
  }
}
