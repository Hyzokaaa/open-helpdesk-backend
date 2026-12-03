import { DomainValidationError, EntityNotFoundError } from '../../../shared/domain/errors';
import { isAppLanguage } from '../../../shared/domain/app-languages';
import { isUserDateFormat, isUserTheme, isUserTimezone } from '../user-preferences';
import { User } from '../entities/user';
import { normalizeUserName } from '../user-name';
import { UserRepository } from '../repositories/user.repository';
import { parseTicketOpenMode } from '../../../config/domain/services/ticket-open-mode-parse';

interface UpdateProfileProps {
  userId: string;
  firstName?: string;
  lastName?: string;
  language?: string;
  theme?: string;
  dateFormat?: string;
  timezone?: string;
  /** One of the modes, or null to keep the workspace's; left out keeps it. */
  ticketOpenMode?: unknown;
}

export class UpdateUserProfile {
  constructor(private readonly repository: UserRepository) {}

  async execute(props: UpdateProfileProps): Promise<User> {
    // Emails, notices and the app are written only in these: anything else would read as nothing chosen
    if (props.language !== undefined && !isAppLanguage(props.language)) {
      throw new DomainValidationError(`Unsupported language: ${props.language}`);
    }
    // The app would draw, or format dates with, nothing it knows
    if (props.theme !== undefined && !isUserTheme(props.theme)) {
      throw new DomainValidationError(`Unsupported theme: ${props.theme}`);
    }
    if (props.dateFormat !== undefined && !isUserDateFormat(props.dateFormat)) {
      throw new DomainValidationError(`Unsupported date format: ${props.dateFormat}`);
    }
    if (props.timezone !== undefined && !isUserTimezone(props.timezone)) {
      throw new DomainValidationError(`Unknown time zone: ${props.timezone}`);
    }

    const ticketOpenMode = props.ticketOpenMode === undefined ? undefined : parseTicketOpenMode(props.ticketOpenMode);

    const user = await this.repository.findById(props.userId);
    if (!user) throw new EntityNotFoundError('User not found');

    if (props.firstName !== undefined) user.firstName = normalizeUserName(props.firstName);
    if (props.lastName !== undefined) user.lastName = normalizeUserName(props.lastName);
    // Picked by the person: a workspace's default language applied to everyone leaves it alone
    if (props.language !== undefined) {
      user.language = props.language;
      user.languageChosen = true;
    }
    if (props.theme !== undefined) user.theme = props.theme;
    if (props.dateFormat !== undefined) user.dateFormat = props.dateFormat;
    if (props.timezone !== undefined) user.timezone = props.timezone;
    if (ticketOpenMode !== undefined) user.ticketOpenMode = ticketOpenMode;

    await this.repository.update(user);
    return user;
  }
}
