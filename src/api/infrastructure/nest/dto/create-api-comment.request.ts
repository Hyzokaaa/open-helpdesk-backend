import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { TicketDiscardReason } from '../../../../ticket/domain/enums/ticket-discard-reason.enum';

export class CreateApiCommentRequest {
  @ApiProperty({
    description: 'Comment body. HTML is accepted and sanitized on the server. Mention a person with `@[Name](<user id>)` and a team with `@[Name](team:<team id>)` (a `]` or `\\` in the name is written `\\]` or `\\\\`): in a reply they follow the ticket, in an internal note they collaborate on it (they read its internal notes); every agent of a team mentioned is told.',
    example: '<p>We have reset your password, please try again.</p>',
  })
  @IsString()
  @IsNotEmpty()
  content!: string;

  @ApiPropertyOptional({
    example: '01JABCDEF0123456789ABCDEFG',
    description: 'Sends it as one of the workspace\'s statuses (see `GET /ticket-statuses`): the ticket moves to it once the comment is in, as `PATCH /tickets/{id}` with `statusId` would. The change is checked first: when it is refused (400, or 403 for a key creator who may not move this ticket), the comment is not added either. Sending the status the ticket already has changes nothing.',
  })
  @IsString()
  @IsOptional()
  statusId?: string;

  @ApiPropertyOptional({
    enum: [TicketDiscardReason.DUPLICATE, TicketDiscardReason.SPAM, TicketDiscardReason.NO_RESPONSE, TicketDiscardReason.WONT_FIX],
    example: TicketDiscardReason.DUPLICATE,
    description: 'Why, when `statusId` is a discarded status: required there (400 without it), as when changing the status. Ignored otherwise.',
  })
  @IsEnum(TicketDiscardReason)
  @IsOptional()
  discardReason?: TicketDiscardReason;

  @ApiPropertyOptional({
    example: false,
    description: 'An internal note: only members with access to the ticket read it, never the customer side, who gets no email about it. It does not count as a reply (no first response, no status change by itself). It never turns into a reply later.',
  })
  @IsBoolean()
  @IsOptional()
  internal?: boolean;
}
