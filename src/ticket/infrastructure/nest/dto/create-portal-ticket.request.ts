import {
  IsArray,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { APP_LANGUAGES } from '../../../../shared/domain/app-languages';

export class CreatePortalTicketRequest {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsEmail()
  email!: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  subject!: string;

  @IsString()
  @IsNotEmpty()
  description!: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  uploadTokens?: string[];

  @IsOptional()
  customFields?: Record<string, unknown>;

  @IsString()
  @IsOptional()
  departmentId?: string;

  /** The language of the page the ticket was sent from, for an account made for the sender */
  @IsOptional()
  @IsIn(APP_LANGUAGES as unknown as string[])
  language?: string;
}
