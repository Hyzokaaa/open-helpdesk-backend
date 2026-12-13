import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class ShareTicketAiResultRequest {
  @ApiProperty({ description: 'True shows the result to every agent of the ticket; false keeps it for whoever asked for it.' })
  @IsBoolean()
  shared!: boolean;
}
