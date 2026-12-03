import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateApiCommentRequest {
  @ApiProperty({
    description: 'Comment body. HTML is accepted and sanitized on the server.',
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
}
