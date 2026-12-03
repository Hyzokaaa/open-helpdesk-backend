import { IsString } from 'class-validator';

/** Shapes only: which behaviours, colours and names are allowed the domain decides, with codes the client translates. */
export class CreateTicketStatusRequest {
  @IsString()
  behaviour!: string;

  @IsString()
  name!: string;

  @IsString()
  color!: string;
}
