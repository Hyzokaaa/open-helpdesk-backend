import { ArrayMaxSize, IsArray, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';

/** Always the authenticated user's own: there is no `userId` on purpose. The domain checks the keys and widths. */
export class SaveTableLayoutRequest {
  @IsOptional() @IsArray() @ArrayMaxSize(60) @IsString({ each: true }) @MaxLength(60, { each: true })
  order?: string[];

  @IsOptional() @IsObject()
  widths?: Record<string, number>;

  @IsOptional() @IsArray() @ArrayMaxSize(60) @IsString({ each: true }) @MaxLength(60, { each: true })
  hidden?: string[];
}
