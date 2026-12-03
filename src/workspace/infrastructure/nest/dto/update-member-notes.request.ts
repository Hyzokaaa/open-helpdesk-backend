import { IsOptional, IsString, MaxLength } from 'class-validator';
import { MEMBER_NOTES_MAX } from '../../../domain/services/workspace-member-update-notes';

export class UpdateMemberNotesRequest {
  @IsOptional() @IsString() @MaxLength(MEMBER_NOTES_MAX) notes!: string | null;
}
