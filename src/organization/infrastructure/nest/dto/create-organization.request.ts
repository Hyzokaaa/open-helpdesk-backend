import { IsArray, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateOrganizationRequest {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsString()
  @IsOptional()
  description?: string;

  /** Internal notes, never shown to contacts. */
  @IsString()
  @IsOptional()
  notes?: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  domains?: string[];

  /** 1 to 10 letters or digits, unique in the workspace; checked by the domain, which names the reason. */
  @IsString()
  @IsOptional()
  reference?: string | null;
}
