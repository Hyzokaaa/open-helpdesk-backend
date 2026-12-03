import { ArrayMaxSize, IsArray, IsString } from 'class-validator';

/** The kinds of customer email (TicketCustomerNotice) the workspace stops for the contact; the rest go out. */
export class UpdateMemberCustomerEmailsRequest {
  @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) muted!: string[];
}
