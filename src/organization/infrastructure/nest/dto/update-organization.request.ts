import { IsArray, IsOptional, IsString } from 'class-validator';

export class UpdateOrganizationRequest {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  description?: string | null;

  @IsString()
  @IsOptional()
  notes?: string | null;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  domains?: string[];

  /** 1 to 10 letters or digits, unique in the workspace; empty or null removes it. */
  @IsString()
  @IsOptional()
  reference?: string | null;
}
