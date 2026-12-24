import { IsObject, IsOptional } from 'class-validator';

export class RestoreWorkspaceRequest {
  /** What the person agreed to before restoring, for an extension that asks (WorkspaceOpeningGate). */
  @IsOptional()
  @IsObject()
  confirmation?: Record<string, unknown>;
}
