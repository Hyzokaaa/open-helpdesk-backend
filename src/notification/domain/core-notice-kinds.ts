import { NoticeKind } from './notice-kind';

/** Someone joined a workspace's team (admin, supervisor or agent): by invitation, added or imported. */
export const MEMBER_JOINED_NOTICE: NoticeKind = {
  key: 'member-joined',
  audience: 'workspace-admins',
  label: { en: 'New team member', es: 'Nuevo miembro' },
  description: {
    en: 'Someone joins the team of a workspace you administer. Customers are left out.',
    es: 'Alguien entra en el equipo de un workspace que administras. Los clientes no cuentan.',
  },
  descriptionOther: {
    en: 'Someone joins the team of a workspace they administer. Customers are left out.',
    es: 'Alguien entra en el equipo de un workspace que administra. Los clientes no cuentan.',
  },
  // Who comes first: it is what the bell and the subject line can still show when cut short
  headline: { en: '{who} {joined} the {workspace} team', es: '{who} {joined} al equipo de {workspace}' },
  action: { en: 'See the team', es: 'Ver el equipo' },
  icon: '👋',
  defaults: { inApp: true, email: true, matrix: true },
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
  defaults: { inApp: true, email: true, matrix: true },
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
  defaults: { inApp: true, email: true, matrix: false },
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
  defaults: { inApp: true, email: true, matrix: false },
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
  defaults: { inApp: true, email: true, matrix: true },
  mandatory: ['inApp'],
};

export const CORE_NOTICE_KINDS: NoticeKind[] = [MEMBER_JOINED_NOTICE, UPGRADE_AVAILABLE_NOTICE, EMAIL_RULE_NOTICE, EMAIL_RULE_UNASSIGNED_NOTICE, ABUSE_ALERT_NOTICE];
