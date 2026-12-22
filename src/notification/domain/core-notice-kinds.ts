import { NoticeKind } from './notice-kind';

/** Someone joined a workspace as an admin, supervisor or agent: by invitation, added or imported. */
export const MEMBER_JOINED_NOTICE: NoticeKind = {
  key: 'member-joined',
  audience: 'workspace-admins',
  label: { en: 'New member', es: 'Nuevo miembro' },
  description: {
    en: 'Someone joins a workspace you administer as an admin, supervisor or agent. Customers are left out.',
    es: 'Alguien entra como admin, supervisor o agente en un workspace que administras. Los clientes no cuentan.',
  },
  descriptionOther: {
    en: 'Someone joins a workspace they administer as an admin, supervisor or agent. Customers are left out.',
    es: 'Alguien entra como admin, supervisor o agente en un workspace que administra. Los clientes no cuentan.',
  },
  // Who comes first: it is what the bell and the subject line can still show when cut short
  headline: { en: '{who} {joined} {workspace}', es: '{who} {joined} a {workspace}' },
  action: { en: 'See the members', es: 'Ver los miembros' },
  icon: '👋',
};

/**
 * A newer version of Open Helpdesk is out. Only the installation's admins hear of it, and only on
 * the ways the installation leaves on (Administration → Updates). The key is also the type of the
 * in-app notifications sent before it was a NoticeKind, so those keep their name and link.
 */
export const UPGRADE_AVAILABLE_NOTICE: NoticeKind = {
  key: 'upgrade-available',
  audience: 'system-admins',
  label: { en: 'New version available', es: 'Nueva versión disponible' },
  description: {
    en: 'A newer version of Open Helpdesk is out. On Matrix it comes from the installation\'s bot.',
    es: 'Sale una versión nueva de Open Helpdesk. Por Matrix llega del bot de la instalación.',
  },
  headline: { en: 'Open Helpdesk v{version} is available', es: 'Ya está disponible Open Helpdesk v{version}' },
  action: { en: 'See what\'s new', es: 'Ver las novedades' },
  icon: '🚀',
};

/** An email rule's "Notify" action named them (or a department of theirs) for a ticket that came in. */
export const EMAIL_RULE_NOTICE: NoticeKind = {
  key: 'email-rule-notice',
  audience: 'given',
  label: { en: 'An email rule tells you', es: 'Una regla de email te avisa' },
  description: {
    en: 'A ticket came in by email and a rule of the workspace asks to tell you (or your department).',
    es: 'Entra un ticket por correo y una regla del workspace pide avisarte (a ti o a tu departamento).',
  },
  labelOther: { en: 'An email rule tells them', es: 'Una regla de email le avisa' },
  descriptionOther: {
    en: 'A ticket came in by email and a rule of the workspace asks to tell them (or their department).',
    es: 'Entra un ticket por correo y una regla del workspace pide avisarle (a esa persona o a su departamento).',
  },
  headline: { en: '{rule}: {ticket}', es: '{rule}: {ticket}' },
  action: { en: 'Open the ticket', es: 'Abrir el ticket' },
  icon: '📨',
};

/**
 * An email rule asked for a work status (pending, in progress, waiting) but nobody was assigned,
 * so the ticket waits in the queue: the workspace's admins hear of it to give it to someone.
 */
export const EMAIL_RULE_UNASSIGNED_NOTICE: NoticeKind = {
  key: 'email-rule-unassigned',
  audience: 'workspace-admins',
  label: { en: 'Email rule without an assignee', es: 'Regla de email sin asignado' },
  description: {
    en: 'A rule wanted a new ticket in a work status, but nobody was assigned: it waits in the queue.',
    es: 'Una regla quería un ticket nuevo en un estado de trabajo, pero no tiene a nadie asignado: espera en la cola.',
  },
  headline: {
    en: 'The rule {rule} wanted {ticket} in “{status}”, but nobody is assigned',
    es: 'La regla {rule} quería {ticket} en «{status}», pero no tiene a nadie asignado',
  },
  action: { en: 'Assign it', es: 'Asignarlo' },
  icon: '⚠️',
};

/**
 * A workspace went past the installation's limits in the last hour (tickets opened, or customers
 * emailed): what abuse looks like. Only the installation's admins hear of it; in the app it always
 * arrives, being about security.
 */
export const ABUSE_ALERT_NOTICE: NoticeKind = {
  key: 'abuse-alert',
  audience: 'system-admins',
  label: { en: 'Unusual workspace activity', es: 'Actividad inusual en un workspace' },
  description: {
    en: 'A workspace opens more tickets or emails more customers in an hour than the limits in Settings → Safety allow.',
    es: 'Un workspace abre más tickets o envía más correos a clientes en una hora de lo que permiten los límites de Ajustes → Seguridad.',
  },
  headline: {
    en: '{workspace}: {count} {what} in the last hour (limit {limit})',
    es: '{workspace}: {count} {what} en la última hora (límite {limit})',
  },
  action: { en: 'Review workspaces', es: 'Revisar workspaces' },
  icon: '🚨',
  mandatory: ['inApp'],
};

/**
 * Whatever updates this installation (autoupdate.sh, deploy.sh, update.sh) is about to put a new
 * version in: the app may not answer for a minute or two. Only the installation's admins hear of it.
 */
export const UPDATE_STARTED_NOTICE: NoticeKind = {
  key: 'update-started',
  audience: 'system-admins',
  label: { en: 'Update started', es: 'Actualización iniciada' },
  description: {
    en: 'This installation starts updating to a new version: the app may not answer for a minute or two.',
    es: 'Esta instalación empieza a actualizarse a una versión nueva: la aplicación puede no responder uno o dos minutos.',
  },
  headline: { en: 'Updating Open Helpdesk from v{from} to v{to}', es: 'Actualizando Open Helpdesk de v{from} a v{to}' },
  action: { en: 'See the updates', es: 'Ver las actualizaciones' },
  icon: '⏳',
};

/**
 * The installation runs a new version: told by whatever updated it once it is all in place, or by the
 * backend itself when it starts on a version nobody announced (a Docker image, an update by hand).
 */
export const UPDATE_FINISHED_NOTICE: NoticeKind = {
  key: 'update-finished',
  audience: 'system-admins',
  label: { en: 'Update finished', es: 'Actualización terminada' },
  description: {
    en: 'This installation runs a new version.',
    es: 'Esta instalación funciona con una versión nueva.',
  },
  headline: { en: 'Open Helpdesk updated to v{to} (was v{from})', es: 'Open Helpdesk actualizado a v{to} (antes v{from})' },
  action: { en: 'See what\'s new', es: 'Ver las novedades' },
  icon: '✅',
};

/** An update did not go in: the installation stays on the version it had, or is down. */
export const UPDATE_FAILED_NOTICE: NoticeKind = {
  key: 'update-failed',
  audience: 'system-admins',
  label: { en: 'Update failed', es: 'Actualización fallida' },
  description: {
    en: 'An update of this installation did not go in, and why.',
    es: 'Una actualización de esta instalación no se pudo aplicar, y por qué.',
  },
  headline: { en: 'The update to v{to} failed: {why}', es: 'Falló la actualización a v{to}: {why}' },
  action: { en: 'See the updates', es: 'Ver las actualizaciones' },
  icon: '❌',
};

/** A ticket assigned to them (by name or through a team) went past one of its SLA targets. */
export const SLA_BREACHED_NOTICE: NoticeKind = {
  key: 'sla-breached',
  audience: 'given',
  label: { en: 'SLA missed on your ticket', es: 'SLA incumplido en tu ticket' },
  description: {
    en: 'A ticket assigned to you, or to a team of yours, went past its first response or resolution target.',
    es: 'Un ticket asignado a ti, o a un equipo tuyo, supera su objetivo de primera respuesta o de resolución.',
  },
  labelOther: { en: 'SLA missed on their ticket', es: 'SLA incumplido en su ticket' },
  descriptionOther: {
    en: 'A ticket assigned to them, or to a team of theirs, went past its first response or resolution target.',
    es: 'Un ticket asignado a esa persona, o a un equipo suyo, supera su objetivo de primera respuesta o de resolución.',
  },
  headline: { en: 'SLA missed: {ticket}', es: 'SLA incumplido: {ticket}' },
  action: { en: 'Open the ticket', es: 'Abrir el ticket' },
  icon: '⏰',
};

export const CORE_NOTICE_KINDS: NoticeKind[] = [MEMBER_JOINED_NOTICE, UPGRADE_AVAILABLE_NOTICE, UPDATE_STARTED_NOTICE, UPDATE_FINISHED_NOTICE, UPDATE_FAILED_NOTICE, EMAIL_RULE_NOTICE, EMAIL_RULE_UNASSIGNED_NOTICE, ABUSE_ALERT_NOTICE, SLA_BREACHED_NOTICE];
