import { DomainValidationError } from '../../../shared/domain/errors';
import { AvatarStyle } from '../enums/avatar-style.enum';

const STYLES = Object.values(AvatarStyle) as string[];

/**
 * The avatar style sent in a request: one of the known styles, or null to leave the choice to the
 * level above (a workspace to its installation, an installation to the default).
 */
export function parseAvatarStyle(value: unknown): AvatarStyle | null {
  if (value === null || value === '') return null;
  if (typeof value !== 'string' || !STYLES.includes(value)) {
    throw new DomainValidationError(`Avatar style must be one of: ${STYLES.join(', ')}`);
  }
  return value as AvatarStyle;
}
