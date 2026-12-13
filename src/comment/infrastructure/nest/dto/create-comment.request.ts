import { IsArray, IsBoolean, IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { TicketDiscardReason } from '../../../../ticket/domain/enums/ticket-discard-reason.enum';

export class CreateCommentRequest {
  @IsString()
  @IsNotEmpty()
  content!: string;

  /** Files uploaded beforehand through POST /uploads, attached to the new comment. Ignored when editing. */
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  uploadTokens?: string[];

  /** Sends it as this workspace status: the ticket moves to it once the comment is in. Ignored when editing. */
  @IsString()
  @IsOptional()
  statusId?: string;

  /** Why, when statusId is a discarded status: it is required there, as when changing the status. */
  @IsEnum(TicketDiscardReason)
  @IsOptional()
  discardReason?: TicketDiscardReason;

  /** An internal note: only the team reads it, the customer side never. Only someone on the team can write one. Ignored when editing. */
  @IsBoolean()
  @IsOptional()
  internal?: boolean;
}
