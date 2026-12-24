import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { WORKSPACE_OPENING_GATE, WorkspaceOpeningGate } from '../../../domain/workspace-opening-gate';

/** Finds the gate an extension registered under WORKSPACE_OPENING_GATE, if any. */
@Injectable()
export class WorkspaceOpeningGateResolver implements OnModuleInit {
  private readonly logger = new Logger(WorkspaceOpeningGateResolver.name);
  gate: WorkspaceOpeningGate | null = null;

  constructor(private readonly moduleRef: ModuleRef) {}

  onModuleInit(): void {
    try {
      this.gate = this.moduleRef.get<WorkspaceOpeningGate>(WORKSPACE_OPENING_GATE, { strict: false });
    } catch {
      this.gate = null;
      this.logger.debug('No workspace opening gate registered: whoever may create or restore a workspace just does');
    }
  }
}
