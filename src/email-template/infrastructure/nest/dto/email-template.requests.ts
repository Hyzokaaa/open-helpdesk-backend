import { IsBoolean, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';

/** The texts of one language; the server keeps only the fields this email has. */
export type TextsByField = Record<string, string | null>;

export class SaveEmailTemplateRequest {
  @IsOptional() @IsString() @MaxLength(40) mailboxId?: string | null;
  /** { en: { subject, headline, body }, es: {…} } */
  @IsObject() languages!: Record<string, TextsByField>;
}

export class ResetEmailTemplateRequest {
  @IsOptional() @IsString() @MaxLength(40) mailboxId?: string | null;
  /** Leave out for every language. */
  @IsOptional() @IsString({ each: true }) languages?: string[];
}

export class PreviewEmailTemplateRequest {
  @IsOptional() @IsString() @MaxLength(40) mailboxId?: string | null;
  @IsString() @MaxLength(10) lang!: string;
  @IsObject() texts!: TextsByField;
}

export class UpdateEmailFooterRequest {
  @IsOptional() @IsString() @MaxLength(200) phone?: string | null;
  @IsOptional() @IsString() @MaxLength(200) website?: string | null;
  @IsOptional() @IsObject() hours?: Record<string, string | null>;
}

export class SetMailboxOwnTemplatesRequest {
  @IsBoolean() enabled!: boolean;
}
