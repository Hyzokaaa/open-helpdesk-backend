import { IsBoolean, IsOptional } from 'class-validator';

/** The installation's switches for the new-version notice; what is left out stays as it is. */
export class UpdateSystemNotificationSettingsRequest {
  @IsBoolean()
  @IsOptional()
  upgradeEnabled?: boolean;

  @IsBoolean()
  @IsOptional()
  upgradeEmail?: boolean;

  @IsBoolean()
  @IsOptional()
  upgradeInApp?: boolean;

  @IsBoolean()
  @IsOptional()
  upgradeMatrix?: boolean;
}
