import { TicketStatus } from '../../ticket/domain/enums/ticket-status.enum';
import { LocalizedName, NameTranslations, builtInName } from '../../shared/domain/localized-name';

/**
 * The built-in statuses' names in each language the app is written in, as the app has always
 * shown them. A new language adds its names here; British English reads the English ones.
 */
export const BUILT_IN_STATUS_TRANSLATIONS: Record<TicketStatus, NameTranslations> = {
  [TicketStatus.OPEN]: { en: 'Open', es: 'Abierto' },
  [TicketStatus.PENDING]: { en: 'Assigned', es: 'Asignado' },
  [TicketStatus.IN_PROGRESS]: { en: 'In Progress', es: 'En Progreso' },
  [TicketStatus.WAITING]: { en: 'Waiting on customer', es: 'Esperando al cliente' },
  [TicketStatus.RESOLVED]: { en: 'Resolved', es: 'Resuelto' },
  [TicketStatus.DISCARDED]: { en: 'Discarded', es: 'Descartado' },
};

/** The English names: what an old export without names, or a lost status, falls back to. */
export const BUILT_IN_STATUS_NAMES: Record<TicketStatus, string> = Object.fromEntries(
  Object.entries(BUILT_IN_STATUS_TRANSLATIONS).map(([behaviour, names]) => [behaviour, names.en]),
) as Record<TicketStatus, string>;

/**
 * A built-in status's name for a workspace in `lang`: written in it when the app has it (else in
 * English), with every language's name as its translations.
 */
export function builtInStatusName(behaviour: TicketStatus, lang: string | null | undefined): LocalizedName & { nameLanguage: string } {
  return builtInName(BUILT_IN_STATUS_TRANSLATIONS[behaviour], lang);
}

/**
 * A status's name for integrations (API, webhooks): the name as written, never translated, so a
 * script reading it does not depend on anybody's language.
 */
export function publicStatusName(status: { name: string | null; behaviour: TicketStatus | string }): string {
  return status.name ?? BUILT_IN_STATUS_NAMES[status.behaviour as TicketStatus] ?? String(status.behaviour);
}
