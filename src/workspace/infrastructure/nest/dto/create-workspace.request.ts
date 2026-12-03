import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';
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
}
