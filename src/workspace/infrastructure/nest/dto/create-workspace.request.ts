import { IsIn, IsNotEmpty, IsOptional, IsString, IsObject } from 'class-validator';
import { EMAIL_LANGUAGES } from '../../../domain/services/workspace-update-default-language';

export class CreateWorkspaceRequest {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsOptional()
  description: string = '';

  /** The default language picked while creating it; without it the creator's is taken, as not picked */
  @IsOptional()
  @IsIn(EMAIL_LANGUAGES as unknown as string[])
  defaultLanguage?: string;

  /** What the person agreed to before creating it, for an extension that asks (WorkspaceOpeningGate). */
  @IsOptional()
  @IsObject()
  confirmation?: Record<string, unknown>;
}
