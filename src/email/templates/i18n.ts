type Translations = Record<string, Record<string, string>>;

const APP_NAME = process.env.APP_NAME || 'Open Helpdesk';

const translations: Translations = {
  // Shared
  'email.header': {
    en: APP_NAME,
    es: APP_NAME,
  },
  // The "##-" and "-##" ends are what replies are cut by (see ExtractEmailReply); keep them
  'email.replyMarker': {
    en: '##- Please type your reply above this line -##',
    es: '##- Escribe tu respuesta encima de esta línea -##',
  },
  'email.viewTicket': {
    en: 'View Ticket',
    es: 'Ver ticket',
  },
  // In place of the ticket's link, for someone who cannot open it (the portal is closed and they have no account)
  'email.replyToAddInfo': {
    en: 'Reply to this email to add information.',
    es: 'Responde a este correo para añadir información.',
  },

  // The rows of the data panel shared by the ticket emails
  'email.fieldReference': {
    en: 'Reference',
    es: 'Referencia',
  },
  'email.fieldStatus': {
    en: 'Status',
    es: 'Estado',
  },
  // The footer line that says why the reader gets the email
  'email.why.participant': {
    en: 'You receive this email because you take part in this ticket.',
    es: 'Recibes este correo porque participas en este ticket.',
  },
  'email.why.team': {
    en: 'You receive this email because you are an agent of {workspaceName}.',
    es: 'Recibes este correo porque eres agente de {workspaceName}.',
  },
  'email.why.admin': {
    en: 'You receive this email because you manage {workspaceName}.',
    es: 'Recibes este correo porque administras {workspaceName}.',
  },

  // Ticket created
  'ticketCreated.title': {
    en: 'New Ticket Created',
    es: 'Nuevo ticket creado',
  },
  'ticketCreated.subject': {
    en: 'New ticket',
    es: 'Nuevo ticket',
  },
  'ticketCreated.body': {
    en: '{reporterName} created a new ticket in {workspaceName}.',
    es: '{reporterName} creó un nuevo ticket en {workspaceName}.',
  },
  'ticketCreated.fieldTitle': {
    en: 'Title',
    es: 'Título',
  },
  'ticketCreated.fieldPriority': {
    en: 'Priority',
    es: 'Prioridad',
  },
  'ticketCreated.fieldCategory': {
    en: 'Category',
    es: 'Categoría',
  },

  // Ticket moved to a department (the new ticket email, worded for the move)
  'ticketMoved.title': {
    en: 'Ticket moved to your department',
    es: 'Ticket movido a tu departamento',
  },
  'ticketMoved.subject': {
    en: 'Moved to {departmentName}',
    es: 'Movido a {departmentName}',
  },
  'ticketMoved.body': {
    en: 'A ticket nobody is assigned to was moved to your department {departmentName} in {workspaceName}.',
    es: 'Un ticket sin asignar se ha movido a tu departamento {departmentName} en {workspaceName}.',
  },

  // Ticket assigned
  'ticketAssigned.title': {
    en: 'Ticket Assigned to You',
    es: 'Ticket asignado a ti',
  },
  'ticketAssigned.subject': {
    en: 'Ticket assigned to you',
    es: 'Ticket asignado a ti',
  },
  'ticketAssigned.body': {
    en: 'Hi {assigneeName}, a ticket has been assigned to you in {workspaceName}.',
    es: 'Hola {assigneeName}, se te ha asignado un ticket en {workspaceName}.',
  },
  'ticketUnassigned.title': {
    en: 'Ticket Unassigned',
    es: 'Ticket desasignado',
  },
  'ticketUnassigned.subject': {
    en: 'You have been unassigned from',
    es: 'Has sido desasignado de',
  },
  'ticketUnassigned.body': {
    en: 'You have been unassigned from the following ticket in {workspaceName}.',
    es: 'Has sido desasignado del siguiente ticket en {workspaceName}.',
  },

  // New comment
  'newComment.footer': {
    en: 'Reply to this email to respond · {ticketNumber} · {workspaceName}',
    es: 'Responde a este correo para comentar · {ticketNumber} · {workspaceName}',
  },
  'newComment.footerNoReply': {
    en: 'Open the ticket to respond · {ticketNumber} · {workspaceName}',
    es: 'Abre el ticket para responder · {ticketNumber} · {workspaceName}',
  },
  'newComment.footerPlain': {
    en: '{ticketNumber} · {workspaceName}',
    es: '{ticketNumber} · {workspaceName}',
  },
  'newComment.unattendedNotice': {
    en: 'The customer answered a ticket no agent owns or follows yet.',
    es: 'El cliente respondió en un ticket que ningún agente tiene asignado ni sigue todavía.',
  },
  'newComment.mentionedNotice': {
    en: '{authorName} mentioned you in this comment.',
    es: '{authorName} te mencionó en este comentario.',
  },
  'newComment.internalTag': {
    en: 'Internal note',
    es: 'Nota interna',
  },
  'newComment.internalNotice': {
    en: 'Internal note: only agents see it, the customer does not. Replying to this email adds another internal note.',
    es: 'Nota interna: solo la ven los agentes, el cliente no. Si respondes a este correo, se añade otra nota interna.',
  },
  'newComment.internalMentionedNotice': {
    en: '{authorName} mentioned you in this internal note: only agents see it, the customer does not. Replying to this email adds another internal note.',
    es: '{authorName} te mencionó en esta nota interna: solo la ven los agentes, el cliente no. Si respondes a este correo, se añade otra nota interna.',
  },
  'newComment.files': {
    en: 'Attached files, available in the ticket:',
    es: 'Archivos adjuntos, disponibles en el ticket:',
  },

  // Status changed
  'statusChanged.title': {
    en: 'Status Changed',
    es: 'Estado cambiado',
  },
  'statusChanged.subject': {
    en: 'Ticket status changed',
    es: 'Estado del ticket cambiado',
  },
  'statusChanged.body': {
    en: 'The status of {ticketName} has been updated.',
    es: 'El estado de {ticketName} ha sido actualizado.',
  },
  // Ticket reopened
  'ticketReopened.title': { en: 'Ticket reopened', es: 'Ticket reabierto' },
  'ticketReopened.subject': { en: 'Ticket reopened', es: 'Ticket reabierto' },
  'ticketReopened.body': {
    en: '{name} reopened {ticketName}. It needs work again.',
    es: '{name} ha reabierto {ticketName}. Vuelve a necesitar trabajo.',
  },
  'ticketReopened.resolvedBy': { en: 'It had been resolved by {name}.', es: 'Lo había resuelto {name}.' },
  'ticketReopened.titleRequester': { en: 'We reopened your ticket', es: 'Hemos reabierto tu ticket' },
  'ticketReopened.subjectRequester': { en: 'We reopened your ticket', es: 'Hemos reabierto tu ticket' },
  'ticketReopened.bodyRequester': {
    en: 'We are working on {ticketName} again. We will let you know when it is solved.',
    es: 'Volvemos a trabajar en {ticketName}. Te avisaremos cuando esté resuelto.',
  },
  'reopenReason.issue-persists': { en: 'The problem is still there', es: 'El problema sigue' },
  'reopenReason.closed-without-confirmation': { en: "Closed without the requester's confirmation", es: 'Se cerró sin la conformidad del solicitante' },
  'reopenReason.work-missing': { en: 'Part of the work is missing', es: 'Falta parte del trabajo' },
  'reopenReason.other': { en: 'Other', es: 'Otro' },
  'reopenReason.requester': { en: 'The requester says it is not solved', es: 'El solicitante dice que no está resuelto' },
  'reopenReason.customer-reply': { en: 'The customer replied by email', es: 'El cliente respondió por correo' },
  // Sign-in email changed by an admin, told to the old address
  'loginEmailChanged.subject': { en: 'Your sign-in email has changed', es: 'Ha cambiado tu correo de acceso' },
  'loginEmailChanged.title': { en: 'Your sign-in email has changed', es: 'Ha cambiado tu correo de acceso' },
  'loginEmailChanged.body': {
    en: 'Hi {firstName}, an administrator of {workspaceName} changed the email you sign in with to {newEmail}. From now on you sign in and receive its emails there.',
    es: 'Hola {firstName}, un administrador de {workspaceName} ha cambiado el correo con el que entras a {newEmail}. A partir de ahora entras y recibes sus correos ahí.',
  },
  'loginEmailChanged.signedOut': { en: 'Your open sessions were closed.', es: 'Se han cerrado tus sesiones abiertas.' },
  'loginEmailChanged.unexpected': {
    en: 'If you did not expect this, reply to the workspace or contact its administrators.',
    es: 'Si no lo esperabas, responde al workspace o contacta con sus administradores.',
  },
  // Password reset
  'passwordReset.subject': {
    en: 'Reset your password',
    es: 'Restablecer tu contraseña',
  },
  'passwordReset.title': {
    en: 'Password Reset',
    es: 'Restablecer contraseña',
  },
  'passwordReset.body': {
    en: 'Hi {firstName}, we received a request to reset your password.',
    es: 'Hola {firstName}, recibimos una solicitud para restablecer tu contraseña.',
  },
  'passwordReset.button': {
    en: 'Reset Password',
    es: 'Restablecer contraseña',
  },
  'passwordReset.expiry': {
    en: 'This link will expire in 1 hour.',
    es: 'Este enlace expirará en 1 hora.',
  },
  'passwordReset.ignore': {
    en: 'If you did not request this, you can safely ignore this email.',
    es: 'Si no solicitaste esto, puedes ignorar este correo.',
  },

  // Email verification
  'emailVerification.subject': {
    en: 'Verify your email',
    es: 'Verifica tu correo',
  },
  'emailVerification.title': {
    en: 'Email Verification',
    es: 'Verificación de correo',
  },
  'emailVerification.body': {
    en: 'Hi {firstName}, please verify your email to get started.',
    es: 'Hola {firstName}, por favor verifica tu correo para comenzar.',
  },
  'emailVerification.button': {
    en: 'Verify Email',
    es: 'Verificar correo',
  },
  'emailVerification.expiry': {
    en: 'This link will expire in 24 hours.',
    es: 'Este enlace expirará en 24 horas.',
  },
  'emailVerification.ignore': {
    en: 'If you did not create an account, you can safely ignore this email.',
    es: 'Si no creaste una cuenta, puedes ignorar este correo.',
  },

  // Workspace deletion and restore
  'workspaceLifecycle.deleted.subject': {
    en: 'Workspace "{workspace}" was deleted',
    es: 'Se eliminó el workspace "{workspace}"',
  },
  'workspaceLifecycle.deleted.title': {
    en: '"{workspace}" was deleted',
    es: 'Se eliminó "{workspace}"',
  },
  'workspaceLifecycle.deleted.body': {
    en: 'The workspace "{workspace}" has been deleted and is no longer available. It will be erased for good, with all its tickets and files, on {date}.',
    es: 'El workspace "{workspace}" se ha eliminado y ya no está disponible. Se borrará definitivamente, con todos sus tickets y archivos, el {date}.',
  },
  'workspaceLifecycle.reminder.subject': {
    en: '"{workspace}" will be erased on {date}',
    es: '"{workspace}" se borrará el {date}',
  },
  'workspaceLifecycle.reminder.title': {
    en: 'Last days to restore "{workspace}"',
    es: 'Últimos días para restaurar "{workspace}"',
  },
  'workspaceLifecycle.reminder.body': {
    en: 'The deleted workspace "{workspace}" will be erased for good on {date}, with all its tickets and files. After that it cannot be recovered.',
    es: 'El workspace eliminado "{workspace}" se borrará definitivamente el {date}, con todos sus tickets y archivos. Después no se podrá recuperar.',
  },
  'workspaceLifecycle.restored.subject': {
    en: 'Workspace "{workspace}" was restored',
    es: 'Se restauró el workspace "{workspace}"',
  },
  'workspaceLifecycle.restored.title': {
    en: '"{workspace}" is back',
    es: '"{workspace}" está de vuelta',
  },
  'workspaceLifecycle.restored.body': {
    en: 'The workspace "{workspace}" has been restored and is available again, exactly as it was.',
    es: 'El workspace "{workspace}" se ha restaurado y vuelve a estar disponible, tal como estaba.',
  },
  'workspaceLifecycle.restoreHint': {
    en: 'You can restore it until {date} from your deleted workspaces.',
    es: 'Puedes restaurarlo hasta el {date} desde tus workspaces eliminados.',
  },
  'workspaceLifecycle.restoreButton': {
    en: 'Restore workspace',
    es: 'Restaurar workspace',
  },

  // Daily check of a workspace's custom domain
  'customDomainCheck.failing.subject': {
    en: '{domain} no longer points to your helpdesk',
    es: '{domain} ya no apunta a tu helpdesk',
  },
  'customDomainCheck.failing.title': {
    en: 'We could not reach your helpdesk at {domain}',
    es: 'No hemos podido llegar a tu helpdesk en {domain}',
  },
  'customDomainCheck.failing.body': {
    en: 'Since {date}, the DNS of {domain}, the custom domain of "{workspace}", does not point to this installation. If it stays like this for 3 days, signing in on that domain will always ask for the password: the session of another address is no longer carried over to it.',
    es: 'Desde el {date}, el DNS de {domain}, el dominio propio de "{workspace}", no apunta a esta instalación. Si sigue así 3 días, al entrar en ese dominio siempre se pedirá la contraseña: la sesión de otra dirección ya no se traslada a él.',
  },
  'customDomainCheck.distrusted.subject': {
    en: 'Sessions are no longer carried over to {domain}',
    es: 'La sesión ya no se traslada a {domain}',
  },
  'customDomainCheck.distrusted.title': {
    en: '{domain} still does not point to your helpdesk',
    es: '{domain} sigue sin apuntar a tu helpdesk',
  },
  'customDomainCheck.distrusted.body': {
    en: 'Since {date}, the DNS of {domain}, the custom domain of "{workspace}", does not point to this installation. To keep everyone who signs in safe in case the domain is now someone else\'s, signing in on it always asks for the password until it points here again.',
    es: 'Desde el {date}, el DNS de {domain}, el dominio propio de "{workspace}", no apunta a esta instalación. Para proteger a quien inicia sesión por si el dominio ya es de otra persona, al entrar en él siempre se pedirá la contraseña hasta que vuelva a apuntar aquí.',
  },
  'customDomainCheck.released.subject': {
    en: '{domain} is no longer the domain of your helpdesk',
    es: '{domain} ya no es el dominio de tu helpdesk',
  },
  'customDomainCheck.released.title': {
    en: '{domain} now belongs to another workspace',
    es: '{domain} pertenece ahora a otro workspace',
  },
  'customDomainCheck.released.body': {
    en: 'The DNS of {domain}, the custom domain of "{workspace}", stopped pointing to this installation, and another workspace has now proved it controls the domain. It is that workspace\'s now: "{workspace}" keeps working at the installation\'s own address.',
    es: 'El DNS de {domain}, el dominio propio de "{workspace}", dejó de apuntar a esta instalación, y otro workspace ha demostrado ahora que controla el dominio. Ahora es de ese workspace: "{workspace}" sigue funcionando en la dirección de la instalación.',
  },
  'customDomainCheck.released.fix': {
    en: 'If the domain is still yours, point its DNS here again and verify it in the workspace settings. Otherwise, set a new domain there.',
    es: 'Si el dominio sigue siendo tuyo, vuelve a apuntar su DNS aquí y verifícalo en la configuración del workspace. Si no, pon un dominio nuevo allí.',
  },
  'customDomainCheck.fix': {
    en: 'If you changed the DNS on purpose, remove or update the domain in the workspace settings. Otherwise, restore its CNAME record; once the check passes again, everything goes back to normal by itself.',
    es: 'Si cambiaste el DNS a propósito, quita o actualiza el dominio en la configuración del workspace. Si no, restaura su registro CNAME; en cuanto la comprobación vuelva a pasar, todo vuelve a la normalidad solo.',
  },
  'customDomainCheck.button': {
    en: 'Open the domain settings',
    es: 'Abrir la configuración del dominio',
  },

  // Import welcome
  'importWelcome.subject': {
    en: 'You\'ve been added to a workspace',
    es: 'Has sido agregado a un espacio de trabajo',
  },
  'importWelcome.title': {
    en: 'Welcome!',
    es: '¡Bienvenido!',
  },
  'importWelcome.body': {
    en: 'Hi {firstName}, you\'ve been added to <strong>{workspaceName}</strong>. Set your password to get started.',
    es: 'Hola {firstName}, has sido agregado a <strong>{workspaceName}</strong>. Establece tu contraseña para comenzar.',
  },
  'importWelcome.button': {
    en: 'Set Password',
    es: 'Establecer contraseña',
  },
  'importWelcome.expiry': {
    en: 'This link will expire in 1 hour.',
    es: 'Este enlace expirará en 1 hora.',
  },
  'importWelcome.accessAnytime': {
    en: 'You can access the workspace anytime at: <a href="{workspaceUrl}" style="color: #047857; text-decoration: underline;">{workspaceUrl}</a>',
    es: 'Puedes acceder al workspace en cualquier momento en: <a href="{workspaceUrl}" style="color: #047857; text-decoration: underline;">{workspaceUrl}</a>',
  },

  // Workspace invitation
  'invitation.subject': {
    en: 'You\'ve been invited to a workspace',
    es: 'Has sido invitado a un espacio de trabajo',
  },
  'invitation.title': {
    en: 'Workspace Invitation',
    es: 'Invitación a un workspace',
  },
  'invitation.body': {
    en: '{inviterName} has invited you to join <strong>{workspaceName}</strong>.',
    es: '{inviterName} te ha invitado a unirte a <strong>{workspaceName}</strong>.',
  },
  'invitation.button': {
    en: 'View Invitation',
    es: 'Ver invitación',
  },
  'invitation.expiry': {
    en: 'This invitation will expire in 7 days.',
    es: 'Esta invitación expirará en 7 días.',
  },
  'invitation.accessAnytime': {
    en: 'You can access the workspace anytime at: <a href="{workspaceUrl}" style="color: #047857; text-decoration: underline;">{workspaceUrl}</a>',
    es: 'Puedes acceder al workspace en cualquier momento en: <a href="{workspaceUrl}" style="color: #047857; text-decoration: underline;">{workspaceUrl}</a>',
  },

  // Ticket confirmation (creator)
  'ticketConfirmation.subject': {
    en: 'Your ticket has been created',
    es: 'Tu ticket ha sido creado',
  },
  'ticketConfirmation.title': {
    en: 'Your support request has been received',
    es: 'Tu solicitud de soporte ha sido recibida',
  },
  'ticketConfirmation.body': {
    en: 'We have received your support request and a ticket has been created.',
    es: 'Hemos recibido tu solicitud de soporte y se ha creado un ticket.',
  },
  'ticketConfirmation.fieldTitle': {
    en: 'Title',
    es: 'Título',
  },
  'ticketConfirmation.trackInfo': {
    en: 'You can track the status of your ticket and add comments using the link below.',
    es: 'Puedes seguir el estado de tu ticket y agregar comentarios usando el enlace a continuación.',
  },
  'ticketConfirmation.button': {
    en: 'Track Your Ticket',
    es: 'Seguir tu ticket',
  },
  'ticketConfirmation.updates': {
    en: 'You will also receive email updates when there are new responses.',
    es: 'También recibirás actualizaciones por correo cuando haya nuevas respuestas.',
  },

  // Transfer request
  'transferRequest.subject': {
    en: 'Transfer request',
    es: 'Solicitud de transferencia',
  },
  'transferRequest.title': {
    en: 'Transfer Request',
    es: 'Solicitud de transferencia',
  },
  'transferRequest.body': {
    en: '{requesterName} wants to transfer a ticket to you in {workspaceName}.',
    es: '{requesterName} quiere transferirte un ticket en {workspaceName}.',
  },
  'transferResolved.subject.accepted': {
    en: 'Transfer accepted',
    es: 'Transferencia aceptada',
  },
  'transferResolved.title.accepted': {
    en: 'Transfer Accepted',
    es: 'Transferencia aceptada',
  },
  'transferResolved.body.accepted': {
    en: 'Your transfer request for {ticketName} in {workspaceName} has been accepted.',
    es: 'Tu solicitud de transferencia de {ticketName} en {workspaceName} ha sido aceptada.',
  },
  'transferResolved.status.accepted': { en: 'Accepted', es: 'Aceptada' },
  'transferResolved.status.rejected': { en: 'Rejected', es: 'Rechazada' },
  'transferResolved.status.cancelled': { en: 'Cancelled', es: 'Cancelada' },
  'transferResolved.subject.rejected': {
    en: 'Transfer rejected',
    es: 'Transferencia rechazada',
  },
  'transferResolved.title.rejected': {
    en: 'Transfer Rejected',
    es: 'Transferencia rechazada',
  },
  'transferResolved.body.rejected': {
    en: 'Your transfer request for {ticketName} in {workspaceName} has been rejected.',
    es: 'Tu solicitud de transferencia de {ticketName} en {workspaceName} ha sido rechazada.',
  },
  'transferResolved.subject.cancelled': {
    en: 'Transfer cancelled',
    es: 'Transferencia cancelada',
  },
  'transferResolved.title.cancelled': {
    en: 'Transfer Cancelled',
    es: 'Transferencia cancelada',
  },
  'transferResolved.body.cancelled': {
    en: 'The transfer request for {ticketName} in {workspaceName} has been cancelled.',
    es: 'La solicitud de transferencia de {ticketName} en {workspaceName} ha sido cancelada.',
  },

  // Priorities
  'priority.low': { en: 'Low', es: 'Baja' },
  'priority.medium': { en: 'Medium', es: 'Media' },
  'priority.high': { en: 'High', es: 'Alta' },
  'priority.critical': { en: 'Critical', es: 'Crítica' },

  // Categories
  'category.bug': { en: 'Bug', es: 'Error' },
  'category.issue': { en: 'Issue', es: 'Incidencia' },
  'category.task': { en: 'Task', es: 'Tarea' },

  // Statuses
  'status.open': { en: 'Open', es: 'Abierto' },
  'status.pending': { en: 'Assigned', es: 'Asignado' },
  'status.in-progress': { en: 'In Progress', es: 'En progreso' },
  'status.resolved': { en: 'Resolved', es: 'Resuelto' },
  'status.discarded': { en: 'Discarded', es: 'Descartado' },
  'status.waiting': { en: 'Waiting on customer', es: 'Esperando al cliente' },

  // The end of a notice that is not about a ticket (NoticeTemplate)
  'notice.manage': {
    en: 'You can turn this notice off in Settings → Notifications.',
    es: 'Puedes desactivar este aviso en Ajustes → Notificaciones.',
  },
  'notice.mandatory': {
    en: 'This notice is always sent by email.',
    es: 'Este aviso llega siempre por correo.',
  },

  // CSAT survey
  'csat.subject': {
    en: 'How was your experience?',
    es: '¿Cómo fue tu experiencia?',
  },
  'csat.title': {
    en: 'Your ticket has been resolved',
    es: 'Tu ticket ha sido resuelto',
  },
  'csat.body': {
    en: 'Your ticket {ticketName} has been resolved. We\'d love to hear your feedback.',
    es: 'Tu ticket {ticketName} ha sido resuelto. Nos encantaría conocer tu opinión.',
  },
  'csat.question': {
    en: 'How would you rate your experience?',
    es: '¿Cómo calificarías tu experiencia?',
  },
  'csat.good': { en: 'Good', es: 'Buena' },
  'csat.neutral': { en: 'Neutral', es: 'Neutral' },
  'csat.bad': { en: 'Bad', es: 'Mala' },
  // The page the survey links open: the rating is sent with its button
  'csat.page.title': { en: 'Rate the help you got', es: 'Valora la ayuda que recibiste' },
  'csat.page.about': { en: 'About {ticketName}.', es: 'Sobre {ticketName}.' },
  'csat.page.send': { en: 'Send rating', es: 'Enviar valoración' },
  'csat.page.thanksTitle': { en: 'Thank you for your feedback', es: 'Gracias por tu opinión' },
  'csat.page.thanksBody': { en: 'Your rating helps us improve.', es: 'Tu valoración nos ayuda a mejorar.' },
  'csat.page.alreadyTitle': { en: 'We already have your rating', es: 'Ya tenemos tu valoración' },
  'csat.page.alreadyBody': { en: 'This survey was already answered. Thank you.', es: 'Esta encuesta ya se respondió. Gracias.' },
  'csat.page.notFound': { en: 'This survey is no longer available', es: 'Esta encuesta ya no está disponible' },
};

/** For the test that keeps British English complete: an entry may carry its own 'en-GB' text. */
export const EMAIL_TRANSLATIONS: Readonly<Translations> = translations;

/** The locale dates are written in: 22 November 2026 in British English, November 22, 2026 in American. */
export function dateLocale(lang: string | null | undefined): string {
  if (lang?.toLowerCase().startsWith('es')) return 'es-ES';
  return lang?.toLowerCase() === 'en-gb' ? 'en-GB' : 'en-US';
}

/** The text in that language, else in its base language (es-ES reads es), else in English. */
export function t(key: string, lang: string, vars?: Record<string, string>): string {
  const entry = translations[key];
  if (!entry) return key;

  let text = entry[lang] || entry[lang.slice(0, 2).toLowerCase()] || entry['en'] || key;

  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), () => v); // literal: a "$&" in the value must not expand
    }
  }

  return text;
}
