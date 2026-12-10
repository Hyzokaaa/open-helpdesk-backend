import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

/** What was typed in a people picker; empty asks for the first ones by name. */
export class PeopleLookupRequestDto {
  @IsString()
  @IsOptional()
  @MaxLength(200)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  limit?: number;

  /** Also the contacts of this organization, after the staff (the "@" popup of a ticket of it). */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  organizationId?: string;
}

/** A contact picker's text, or an exact email to tell whether it already belongs to someone. */
export class ContactLookupRequestDto extends PeopleLookupRequestDto {
  @IsString()
  @IsOptional()
  @MaxLength(320)
  email?: string;
}
