import { SystemEmailSettingsRepository } from '../../domain/repositories/system-email-settings.repository';
import { SystemBrandingRepository } from '../../domain/repositories/system-branding.repository';
import { SystemNotificationSettingsRepository } from '../../domain/repositories/system-notification-settings.repository';
import { SystemAnalyticsSettingsRepository } from '../../domain/repositories/system-analytics-settings.repository';
import { SystemInterfaceSettingsRepository } from '../../domain/repositories/system-interface-settings.repository';
import { SystemLanguageSettingsRepository } from '../../../user/domain/repositories/system-language-settings.repository';
import { SystemAiSettingsRepository } from '../../../ai/domain/repositories/system-ai-settings.repository';
import { ResolveAiConfig } from '../../../ai/domain/services/ai-config-resolve';
import { StorageService } from '../../../shared/domain/storage-service';
import { toPublicAnalyticsConfig } from '../../domain/services/analytics-public-config';
import { DEFAULT_AVATAR_STYLE } from '../../domain/enums/avatar-style.enum';
import { DEFAULT_TICKET_OPEN_MODE } from '../../domain/enums/ticket-open-mode.enum';

export interface PublicConfigRepositories {
  email: SystemEmailSettingsRepository;
  branding: SystemBrandingRepository;
  notifications: SystemNotificationSettingsRepository;
  analytics: SystemAnalyticsSettingsRepository;
  language: SystemLanguageSettingsRepository;
  interface: SystemInterfaceSettingsRepository;
  ai: SystemAiSettingsRepository;
}

/** What the installation's environment adds: read by the controller, so this stays free of process.env. */
export interface PublicConfigEnvironment {
  emailFrom: string | null;
  // Email set up in the environment rather than in Administration
  emailInEnvironment: boolean;
  sessionRememberDays: number;
  appUrl: string;
}

export type PublicConfig = Awaited<ReturnType<GetPublicConfigQuery['execute']>>;

/**
 * What any visitor's browser needs before signing in: the installation's name and look, its language,
 * what is set up. One answer for every edition: an edition that adds to it (the cloud) starts from this
 * one, so a setting added here reaches it too.
 */
export class GetPublicConfigQuery {
  constructor(
    private readonly repositories: PublicConfigRepositories,
    private readonly storage: StorageService,
  ) {}

  async execute(environment: PublicConfigEnvironment) {
    const r = this.repositories;
    const [email, branding, notifications, analytics, language, interfaceSettings] = await Promise.all([
      r.email.find(), r.branding.find(), r.notifications.find(), r.analytics.find(), r.language.find(), r.interface.find(),
    ]);
    return {
      upgradeNotificationsEnabled: notifications?.upgradeEnabled ?? true,
      saasMode: false,
      // A provider set in Administration that can be used (its key still readable)
      aiEnabled: !!(await new ResolveAiConfig(r.ai).resolve({})),
      emailConfigured: !!email?.smtpHost || environment.emailInEnvironment,
      systemEmailFrom: email?.smtpFrom || environment.emailFrom,
      brandingAppName: branding?.appName ?? null,
      brandingAppSubtitle: branding?.appSubtitle ?? null,
      brandingLogo: branding?.logo ? await this.storage.getPresignedUrl(branding.logo) : null,
      brandingIcon: branding?.icon ? await this.storage.getPresignedUrl(branding.icon) : null,
      // How people without a photo are drawn outside a workspace, and in those that keep this choice
      avatarStyle: branding?.avatarStyle ?? DEFAULT_AVATAR_STYLE,
      // Where tickets open in the workspaces and for the people that keep this choice
      ticketOpenMode: interfaceSettings?.ticketOpenMode ?? DEFAULT_TICKET_OPEN_MODE,
      analytics: toPublicAnalyticsConfig(analytics),
      // The installation's default language, before the browser's; null leaves it to the browser
      defaultLanguage: language?.defaultLanguage ?? null,
      // How long "keep me signed in" lasts, so the sign-in page can say it
      sessionRememberDays: environment.sessionRememberDays,
      // The installation's own address, through which a custom domain picks up the session of another (#37)
      appUrl: environment.appUrl,
    };
  }
}
