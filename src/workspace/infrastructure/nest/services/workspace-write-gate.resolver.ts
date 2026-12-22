import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { WORKSPACE_WRITE_GATE, WorkspaceWriteGate } from '../../../domain/workspace-write-gate';
import { EnsureWorkspaceWritable } from '../../../domain/services/workspace-ensure-writable';

/**
 * Finds the installation's write gate, if an extension registered one under WORKSPACE_WRITE_GATE, and
 * hands out the service that asks it. Provided by each module whose controllers need it.
 */
@Injectable()
export class WorkspaceWriteGateResolver implements OnModuleInit {
  private readonly logger = new Logger(WorkspaceWriteGateResolver.name);
  private gate: WorkspaceWriteGate | null = null;

  constructor(private readonly moduleRef: ModuleRef) {}

  onModuleInit(): void {
    try {
      this.gate = this.moduleRef.get<WorkspaceWriteGate>(WORKSPACE_WRITE_GATE, { strict: false });
    } catch {
      this.gate = null;
      this.logger.debug('No workspace write gate registered: every workspace may write');
    }
  }

  ensureWritable(): EnsureWorkspaceWritable {
    return new EnsureWorkspaceWritable(this.gate);
  }
}
