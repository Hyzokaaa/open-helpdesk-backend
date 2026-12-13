import { IsEnum, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { TicketAiResultKind } from '../../../../ticket/domain/enums/ticket-ai-result-kind.enum';
import { AI_LANGUAGE_CODE_PATTERN } from '../../../domain/ai-request-limits';

export class RequestTicketAiResultRequest {
  /** Named by slug like the other AI requests: the SaaS plan-limit guard reads it from the body. */
  @IsString()
  @IsNotEmpty()
  workspaceSlug!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  ticketId!: string;

  @IsEnum(TicketAiResultKind)
  kind!: TicketAiResultKind;

  /** The language code to translate to, like `es`; only for a translation. */
  @IsOptional()
  @IsString()
  @Matches(AI_LANGUAGE_CODE_PATTERN)
  language?: string;
}
