import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class ResolveMatrixHomeserverRequest {
  /** @user:server */
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  userId!: string;
}
