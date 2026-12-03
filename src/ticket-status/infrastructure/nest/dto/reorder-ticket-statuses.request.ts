import { IsArray, IsString } from 'class-validator';

export class ReorderTicketStatusesRequest {
  @IsArray()
  @IsString({ each: true })
  ids!: string[];
}
