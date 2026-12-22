import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsString } from 'class-validator';

/** An agent or a team a ticket is assigned to. */
export class TicketAssigneeRequest {
  @ApiProperty({ enum: ['agent', 'team'], description: 'An agent (a user id) or a team.' })
  @IsIn(['agent', 'team'])
  type!: 'agent' | 'team';

  @ApiProperty({ description: 'The user id of the agent, or the team id.' })
  @IsString()
  id!: string;
}
