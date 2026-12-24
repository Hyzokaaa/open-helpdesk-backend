/**
 * A changelog text. 'en-GB' is there only when the British spelling differs (organisation,
 * colour…); British English reads 'en' otherwise. A test keeps it from being forgotten.
 */
export interface ChangelogText {
  en: string;
  es: string;
  'en-GB'?: string;
}

export type ChangelogFeature = ChangelogText;

export interface ChangelogCategory {
  title: ChangelogText;
  features: ChangelogFeature[];
}

export interface ChangelogVersion {
  version: string;
  date: string;
  categories: ChangelogCategory[];
}

export const coreChangelog: ChangelogVersion[] = [
  {
    version: '1.46.0',
    date: '2026-12-23',
    categories: [
      {
        title: { en: 'Notifications', es: 'Notificaciones' },
        features: [
          { en: 'The agents of a department are told about unassigned tickets that arrive in it or are moved to it, in the app, by email or on Matrix as their notice settings say', es: 'Los agentes de un departamento reciben un aviso de los tickets sin asignar que llegan a él o se mueven a él, en la app, por correo o en Matrix según sus ajustes de avisos' },
          { en: 'Personal notices on Matrix also reach the customers of a workspace, not only its agents', es: 'Los avisos personales en Matrix llegan también a los clientes de un workspace, no solo a sus agentes' },
          { en: 'Customers are no longer told that a ticket needs an assignee: that notice is for agents', es: 'Los clientes ya no reciben el aviso de que un ticket está sin asignar, que es para los agentes' },
        ],
      },
      {
        title: { en: 'Audit log', es: 'Registro de auditoría' },
        features: [
          { en: 'Every personal Matrix notice is recorded in a Notifications category, kept for 30 days, with its own filter and retention setting', es: 'Cada aviso personal de Matrix queda registrado en una categoría Notificaciones, que se conserva 30 días, con su propio filtro y ajuste de retención' },
        ],
      },
      {
        title: { en: 'Fixes', es: 'Correcciones' },
        features: [
          { en: 'Importing a workspace now brings the answers to its satisfaction surveys correctly', es: 'Al importar un workspace, las respuestas a sus encuestas de satisfacción llegan bien' },
        ],
      },
    ],
  },
  {
    version: '1.45.0',
    date: '2026-12-22',
    categories: [
      {
        title: { en: 'Teams', es: 'Equipos' },
        features: [
          { en: 'Teams: groups of agents you work with, such as Level 1 or Night shift, in their own page. Admins and supervisors create them and choose their agents; an agent can be in several teams. Deleted teams can be restored with their agents', es: 'Equipos: grupos de agentes con los que trabajas, como Nivel 1 o Turno de noche, en su propia página. Administradores y supervisores los crean y eligen sus agentes; un agente puede estar en varios equipos. Un equipo eliminado se puede restaurar con sus agentes' },
          { en: 'A department can have teams as well as agents, and a team can be in several departments. The agents of its teams count as the department\x27s: an email rule that notifies the department tells them, and "My departments" in the ticket list includes them', es: 'Un departamento puede tener equipos además de agentes, y un equipo puede estar en varios departamentos. Los agentes de sus equipos cuentan como del departamento: una regla de correo que avisa al departamento les avisa, y «Mis departamentos» en la lista de tickets los incluye' },
          { en: 'Each department says what happens to its new tickets: they stay in the queue, as until now, or are assigned to the agents and teams you choose. It applies however the ticket arrives (dashboard, portal, email or API) and when a ticket in the queue is moved to the department. An email rule that assigns the ticket wins', es: 'Cada departamento dice qué pasa con sus tickets nuevos: se quedan en la cola, como hasta ahora, o se asignan a los agentes y equipos que elijas. Vale llegue como llegue el ticket (panel, portal, correo o API) y también al mover al departamento un ticket que está en la cola. Si una regla de correo asigna el ticket, gana la regla' },
          { en: 'Email rules assign a ticket to several agents and teams, and their "Notify" action can tell a team. Existing rules keep working as they were', es: 'Las reglas de correo asignan un ticket a varios agentes y equipos, y su acción «Avisar» puede avisar a un equipo. Las reglas que ya tenías funcionan igual' },
          { en: 'A Matrix room can be for a team: it hears of the tickets assigned to it, and when one stops being its', es: 'Una sala de Matrix puede ser de un equipo: recibe los avisos de los tickets que tiene asignados, y se entera cuando uno deja de ser suyo' },
          { en: 'Reports show each team\x27s tickets: open now, and resolved in the period', es: 'Los informes muestran los tickets de cada equipo: los abiertos ahora y los resueltos en el periodo' },
          { en: 'Workspace export and import carry teams, their agents and the departments they are in', es: 'Exportar e importar un workspace incluye los equipos, sus agentes y los departamentos en los que están' },
          { en: 'A ticket can be assigned to several agents and teams at once. Assigning a team takes it out of the queue as assigning an agent does, and every member of the team has it: it shows in their tickets ("via Level 1"), they can work on it and answer it, and its first response can be theirs. Each person hears of an assignment once. Only an agent assigned by name can transfer a ticket, and whoever takes it replaces them', es: 'Un ticket puede asignarse a varios agentes y equipos a la vez. Asignar un equipo saca el ticket de la cola igual que asignar un agente, y todos los miembros del equipo lo tienen: les sale en sus tickets («vía Nivel 1»), pueden trabajarlo y responderlo, y su respuesta puede ser la primera. Cada persona se entera de una asignación una sola vez. Solo un agente asignado por su nombre puede transferir un ticket, y quien lo acepta le sustituye' },
          { en: 'An agent who asked for a ticket stays its requester when their team is assigned to it; it is their work only once it is assigned to them by name', es: 'Un agente que pidió un ticket sigue siendo quien lo pide aunque se asigne a su equipo; solo es trabajo suyo cuando se le asigna por su nombre' },
          { en: 'A deleted team leaves the tickets it had, also those in the bin; those left with nobody go back to the queue. Its people are told in the app only', es: 'Un equipo eliminado sale de los tickets que tenía, también de los que están en la papelera; los que se quedan sin nadie vuelven a la cola. Sus miembros se enteran solo en la app' },
          { en: 'A team with no agents cannot be assigned. Someone who leaves the workspace leaves its teams, and a member who becomes a contact no longer gets the team\x27s tickets', es: 'No se puede asignar un equipo sin agentes. Quien sale del workspace sale de sus equipos, y un miembro que pasa a ser contacto deja de recibir los tickets del equipo' },
          { en: 'The ticket list can be filtered by team, and the activity says who was assigned and who was taken off', es: 'La lista de tickets se puede filtrar por equipo, y la actividad dice a quién se asignó y a quién se quitó' },
          { en: 'Reopening shows who will take the ticket, agents and teams, and lets you change them', es: 'Al reabrir se ve quién se queda el ticket, agentes y equipos, y se puede cambiar' },
          { en: 'Each agent gets their own assignment email, greeting them by name', es: 'Cada agente recibe su propio correo de asignación, con su nombre' },
          { en: 'Collaborators: agents and teams who read and write a ticket\x27s internal notes without editing it. Mentioning an agent or a team in an internal note makes them collaborators (the note says so before it is sent); admins, supervisors and whoever has the ticket can add and remove them by hand', es: 'Colaboradores: agentes y equipos que leen y escriben las notas internas de un ticket sin editarlo. Mencionar a un agente o a un equipo en una nota interna los hace colaboradores (la nota lo avisa antes de enviarse); administradores, supervisores y quien tiene el ticket pueden añadirlos y quitarlos a mano' },
          { en: 'An agent who only follows a ticket no longer reads its internal notes: following is not working on it. Admins and supervisors always read them', es: 'Un agente que solo sigue un ticket ya no lee sus notas internas: seguir no es trabajar en él. Administradores y supervisores las leen siempre' },
          { en: 'Teams can be mentioned: every agent of the team is told, and in a reply the team follows the ticket', es: 'Se puede mencionar a un equipo: se avisa a todos sus agentes y, en una respuesta, el equipo pasa a seguir el ticket' },
          { en: 'Mentions in tickets link to the person\x27s page, or to the teams, for whoever can open them; for anyone else they are highlighted text', es: 'Las menciones de los tickets llevan a la página de la persona, o a los equipos, a quien puede abrirlas; para los demás son texto resaltado' },
          { en: 'Whoever has a ticket (assigned by name or through a team) is told when it misses its SLA, in the app, by email or chat as their notice settings say. The ticket\x27s agent notices can silence it', es: 'Quien tiene un ticket (asignado por su nombre o por un equipo) recibe un aviso cuando incumple su SLA, en la app, por correo o por chat según sus ajustes de avisos. Los avisos de agentes del ticket pueden silenciarlo' },
          { en: 'Agent statistics count the tickets assigned to the agent by name, not those of their teams, and the list under the cards counts the same', es: 'Las estadísticas de un agente cuentan los tickets asignados a él por su nombre, no los de sus equipos, y la lista bajo las tarjetas cuenta lo mismo' },
          { en: 'Two teams or two departments of a workspace cannot share a name. A deleted one restored when its name is taken comes back as "Name (2)"', es: 'Dos equipos, o dos departamentos, de un workspace no pueden llamarse igual. Si se restaura uno borrado cuyo nombre ya está en uso, vuelve como «Nombre (2)»' },
          { en: 'A team with no agents shows as such wherever teams are chosen, and cannot be picked. A department attended only by its teams says so', es: 'Un equipo sin agentes se ve así en todos los sitios donde se elige un equipo, y no se puede escoger. Un departamento atendido solo por sus equipos lo indica' },
          { en: 'The ticket list can be filtered by who has the ticket ("Assigned: to me" or "unassigned") and by "My teams"', es: 'La lista de tickets se puede filtrar por quién lo tiene («Asignado: a mí» o «sin asignar») y por «Mis equipos»' },
          { en: 'Mentions keep searching after a space ("@Level 2"), and names with brackets work', es: 'Las menciones siguen buscando después de un espacio («@Level 2»), y funcionan los nombres con corchetes' },
          { en: 'Customers never see who collaborates on a ticket, nor the teams on it. When no agent can be named, they don\x27t see the "Assignee" row', es: 'El cliente nunca ve quién colabora en un ticket ni los equipos que lo llevan. Si no hay ningún agente que nombrar, no ve la fila «Asignado»' },
          { en: 'Agents see the teams a ticket is assigned to, also when they only follow it', es: 'Los agentes ven los equipos asignados a un ticket, también cuando solo lo siguen' },
          { en: 'Unassigning yourself says who keeps the ticket, and whether you still have it through a team', es: 'Al desasignarte se indica quién se queda el ticket y si lo sigues teniendo a través de un equipo' },
          { en: 'Mentioning the requester, or whoever has the ticket, in a reply no longer makes them a follower: they already hear of everything', es: 'Mencionar en una respuesta a quien pidió el ticket, o a quien lo tiene, ya no lo hace seguidor, porque ya se entera de todo' },
          { en: 'Matrix rooms that hear of comments only say there is a new internal note; its text reaches only the room of a team the ticket is assigned to', es: 'Las salas de Matrix que reciben comentarios solo avisan de que hay una nota interna nueva; su texto llega únicamente a la sala de un equipo que tiene el ticket' },
          { en: 'A department\x27s "New tickets" setting never gives a ticket to whoever asked for it, nor to a team they are the only agent of; with nobody left, it goes to the queue, and its activity says why', es: 'El ajuste «Tickets nuevos» de un departamento nunca asigna el ticket a quien lo pide, ni a un equipo del que es el único agente; si no queda nadie, va a la cola, y su actividad lo explica' },
          { en: 'A deleted team stops following and collaborating on tickets, and restoring it does not give that back', es: 'Un equipo eliminado deja de seguir los tickets y de colaborar en ellos, y al restaurarlo no recupera nada de eso' },
          { en: 'Each team has its own page, where its name, agents and departments are changed; whoever does not manage teams sees it read-only', es: 'Cada equipo tiene su página, donde se cambian su nombre, sus agentes y los departamentos en los que está; quien no los gestiona la ve en solo lectura' },
          { en: 'Statistics for each team, as an agent has: its resolved and pending tickets, first response and resolution times, and customer satisfaction. Whoever sees reports and the team\x27s own agents can see them', es: 'Estadísticas de cada equipo, como las de un agente: sus tickets resueltos y pendientes, los tiempos de primera respuesta y de resolución, y la satisfacción de los clientes. Las ven quien ve los informes y los agentes del equipo' },
          { en: 'Reports, the list of teams and each team\x27s page lead to its statistics, and an agent\x27s statistics lead to their member page', es: 'Desde los informes, la lista de equipos y la página de cada equipo se llega a sus estadísticas, y desde las estadísticas de un agente, a su ficha' },
          { en: 'In the ticket list and the board, the first team a ticket is assigned to is named beside its assignees, with how many more', es: 'En la lista de tickets y en el tablero, junto a los asignados se ve el nombre del primer equipo y cuántos más hay' },
          { en: 'Public API and webhooks: a ticket has `assignees` (agents and teams) instead of `assigneeId`; the assignment webhook sends `assignees` and `previousAssignees`', es: 'API pública y webhooks: un ticket tiene `assignees` (agentes y equipos) en lugar de `assigneeId`; el webhook de asignación envía `assignees` y `previousAssignees`' },
        ],
      },
      {
        title: { en: 'Email', es: 'Correo' },
        features: [
          { en: 'An email address replies either with its own mail account or as the workspace sender. The option "this address, sent through the workspace sender\x27s server" is gone: addresses that used it now have that same server and account as their own, so they keep sending as before', es: 'Una dirección de correo responde con su propia cuenta de correo o por el remitente del workspace. Desaparece la opción «esta dirección, enviada por el servidor del remitente del workspace»: las direcciones que la usaban tienen ahora ese mismo servidor y cuenta como propios, así que siguen enviando igual' },
          { en: 'Email notices to agents about a ticket (new ticket, assignment, status change, reopening, mention) come from the workspace sender, not from the address the ticket came in through, and no longer fill that address\x27s Sent folder', es: 'Los avisos por correo a los agentes sobre un ticket (ticket nuevo, asignación, cambio de estado, reapertura, mención) llegan desde el remitente del workspace, no desde la dirección por la que entró el ticket, y ya no llenan su carpeta de Enviados' },
          { en: 'An email address with its own mail account can reply as another address (a noreply, a department\x27s…): customers see that address, their replies still come back to the ticket, and a copy is kept in that address\x27s Sent folder when it is one of your mailboxes', es: 'Una dirección de correo con su propia cuenta puede responder como otra dirección (un noreply, la de un departamento…): los clientes ven esa dirección, sus respuestas siguen llegando al ticket y la copia se guarda en los Enviados de esa dirección si es uno de tus buzones' },
          { en: 'An email address never replies from the installation\x27s address: one set to reply as the workspace sender sends nothing while the workspace has none, and its settings say so. Each email that does not go out is in the audit log with the reason', es: 'Una dirección de correo nunca responde desde la dirección de la instalación: si responde por el remitente del workspace y el workspace no tiene, no envía y sus ajustes lo dicen. Cada correo que no sale queda en el registro de auditoría con el motivo' },
          { en: '"Send me a test" in the email templates goes out the way the real emails do: from the address being tested, or the workspace sender, and only from the installation when the workspace has neither. A workspace with its own sender can test its templates even when the installation has no email set up', es: '«Enviarme una prueba» de las plantillas de correo sale como los correos reales: desde la dirección que se prueba o el remitente del workspace, y solo desde la instalación si el workspace no tiene ninguno. Un workspace con remitente propio puede probar sus plantillas aunque la instalación no tenga correo configurado' },
          { en: 'An agent who asks for something (opens a ticket for themselves, writes to a mailbox or uses the portal) is its requester on that ticket, as anyone who asks: they get the confirmation, replies and status changes as a customer does, in the thread they can answer, and the satisfaction survey. Their replies count as the customer\x27s: they take the ticket out of waiting, reopen it when it is closed and do not count as its first response. They are not emailed what they do themselves, as a customer is not. In the dashboard they can always open and answer it, without editing it or seeing its internal notes (following it does not change that); a note that mentions them reaches them. They can take it from the queue, and reopen it when resolved, as in the portal. Admins and supervisors keep seeing everything. Once it is assigned to them it is their work, and they hear of it as the agents do. Tickets opened through the API without naming a customer are not affected', es: 'Un agente que pide algo (abre un ticket para sí mismo, escribe a un buzón o usa el portal) es en ese ticket quien lo pide, como cualquiera: recibe la confirmación, las respuestas y los cambios de estado como un cliente, en el hilo al que puede responder, y la encuesta de satisfacción. Sus respuestas cuentan como del cliente: sacan el ticket de la espera, lo reabren si está cerrado y no cuentan como primera respuesta. No recibe por correo lo que hace él mismo, igual que un cliente. En el panel siempre puede abrirlo y responder, sin editarlo ni ver sus notas internas (seguirlo no cambia eso); una nota que le menciona sí le llega. Puede cogerlo de la cola y, si está resuelto, reabrirlo como en el portal. Administradores y supervisores lo siguen viendo todo. Cuando se le asigna, es trabajo suyo y se entera como los agentes. Los tickets abiertos por la API sin indicar un cliente no cambian' },
          { en: 'The first response of a ticket that has an assignee is its assignee\x27s: a reply from another agent no longer counts. While it has none, the first reply of any agent does', es: 'La primera respuesta de un ticket con persona asignada es la suya: la respuesta de otro agente ya no cuenta. Mientras no tenga, cuenta la primera respuesta de cualquier agente' },
          { en: 'Emails of tickets opened in the portal, the dashboard or the API ask customers to reply to the mailbox the workspace sender uses, or always the same mailbox if it has none; before, it could change from one email to the next', es: 'Los correos de los tickets abiertos en el portal, el panel o la API piden al cliente que responda al buzón que usa el remitente del workspace, o siempre al mismo si no hay; antes podía cambiar de un correo a otro' },
        ],
      },
      {
        title: { en: 'Portal', es: 'Portal' },
        features: [
          { en: 'The customer portal shows the workspace\x27s icon above its name when it has no logo, and in the browser tab; the Open Helpdesk link at the bottom now looks like a link', es: 'El portal de clientes muestra el icono del workspace encima de su nombre cuando no tiene logo, y en la pestaña del navegador; el enlace a Open Helpdesk del pie ahora se ve como un enlace' },
        ],
      },
      {
        title: { en: 'Reports', es: 'Informes' },
        features: [
          { en: 'Reports and statistics redesigned: each figure shows how it moved against the period before, tickets per day cover every day of the period, and categories, priorities, organizations, agents and teams are ranked lists you can read at a glance. Agent and team rows open their statistics', es: 'Informes y estadísticas rediseñados: cada cifra dice cómo ha cambiado frente al periodo anterior, los tickets por día cubren todos los días del periodo, y categorías, prioridades, organizaciones, agentes y equipos son listas ordenadas que se leen de un vistazo. Las filas de agentes y equipos abren sus estadísticas', 'en-GB': 'Reports and statistics redesigned: each figure shows how it moved against the period before, tickets per day cover every day of the period, and categories, priorities, organisations, agents and teams are ranked lists you can read at a glance. Agent and team rows open their statistics' },
        ],
      },
      {
        title: { en: 'Workspaces', es: 'Espacios de trabajo' },
        features: [
          { en: 'The workspace switcher\x27s search also finds your own workspaces, and ignores accents and letters that look alike (an l typed for an I, or Cyrillic letters that look Latin). Other workspaces are listed newest first', es: 'La búsqueda del selector de workspaces también encuentra tus propios workspaces, y no tiene en cuenta los acentos ni las letras que se parecen (una l escrita por una I, o letras cirílicas que parecen latinas). Los demás workspaces salen de más nuevo a más antiguo' },
        ],
      },
      {
        title: { en: 'Administration', es: 'Administración' },
        features: [
          { en: 'Searching workspaces and people in Administration finds them whatever look-alike letters their names use, so a name written with a Cyrillic letter or an l in place of an I is not missed', es: 'Buscar workspaces y personas en Administración los encuentra aunque sus nombres usen letras que se parecen, así que no se escapa un nombre escrito con una letra cirílica o con una l en lugar de una I' },
        ],
      },
      {
        title: { en: 'Fixes', es: 'Correcciones' },
        features: [
          { en: 'Opening the address of a workspace that doesn\x27t exist, or isn\x27t yours, says so instead of showing an empty list', es: 'Abrir la dirección de un workspace que no existe, o que no es tuyo, lo indica en lugar de mostrar una lista vacía' },
          { en: 'A ticket\x27s notice settings can be chosen with the mouse again', es: 'Los avisos de un ticket se pueden elegir de nuevo con el ratón' },
          { en: 'A wrong current password when changing it says so, instead of signing you out', es: 'Una contraseña actual incorrecta al cambiarla se indica, en lugar de cerrar la sesión' },
          { en: 'After accepting a ticket transfer, its internal notes show without reloading', es: 'Al aceptar la transferencia de un ticket, sus notas internas aparecen sin recargar' },
          { en: 'Names with "&" or "\x27" in mentions show correctly in emails', es: 'Los nombres con «&» o «\x27» en las menciones se ven bien en los correos' },
          { en: 'Supervisors who invite people see correctly whether invitations go out by email', es: 'Los supervisores que invitan a gente ven correctamente si las invitaciones salen por correo' },
          { en: 'Mentions are readable in the dark theme', es: 'Las menciones se leen bien en el tema oscuro' },
          { en: 'Connections to mail servers, Matrix, webhooks and other services no longer fail on slow networks where one of the server\x27s addresses cannot be reached (often IPv6): each address gets up to 5 seconds before the next one is tried', es: 'Las conexiones a servidores de correo, Matrix, webhooks y otros servicios ya no fallan en redes lentas donde una de las direcciones del servidor no es alcanzable (a menudo IPv6): cada dirección tiene hasta 5 segundos antes de probar la siguiente' },
        ],
      },
    ],
  },
  {
    version: '1.44.0',
    date: '2026-12-13',
    categories: [
      {
        title: { en: 'Matrix', es: 'Matrix' },
        features: [
          { en: 'Settings → Notifications shows how each bot\x27s chat stands: active, invitation not accepted, paused, not opened yet. An invitation never accepted was the usual reason for personal notices that did not ring: they reached the chat but Matrix only rings in chats you have joined. "Invite me again" sends a new invitation that rings', es: 'Ajustes → Notificaciones muestra cómo está el chat de cada bot: activo, invitación sin aceptar, en pausa o aún sin abrir. Una invitación nunca aceptada era el motivo habitual de los avisos personales que no sonaban: llegaban al chat, pero Matrix solo suena en los chats en los que estás. "Invitarme de nuevo" manda una invitación nueva que suena' },
          { en: 'The message a bot sends when its chat is reconnected now rings too', es: 'El mensaje que manda un bot al reconectar su chat ahora también suena' },
          { en: 'Settings → Notifications also lists your workspaces that no bot writes for (neither their own nor the installation\x27s), whose tickets can never reach you on Matrix, with a link to connect one. When a notice cannot go out for that reason, the system logs and the workspace\x27s audit log say so', es: 'Ajustes → Notificaciones también lista tus workspaces para los que no escribe ningún bot (ni el suyo ni el de la instalación), cuyos tickets nunca te pueden llegar por Matrix, con un enlace para conectar uno. Cuando un aviso no puede salir por eso, lo dicen los logs de sistema y el registro de auditoría del workspace' },
          { en: 'Each bot in Settings → Notifications has a "Send test" button: it writes a test notice in your chat with that bot, the same way real notices go, and says whether it went out or what Matrix answered. The bot in a workspace\x27s Matrix settings and the installation\x27s in Administration have "Send me a test", which does the same from that bot to the admin who presses it. So you can tell a notice that never left from one your Matrix client keeps quiet', es: 'Cada bot de Ajustes → Notificaciones tiene un botón "Enviar prueba": escribe un aviso de prueba en tu chat con ese bot, igual que los avisos reales, y dice si salió o qué respondió Matrix. El bot de los ajustes de Matrix de un workspace y el de la instalación en Administración tienen "Enviarme una prueba", que hace lo mismo desde ese bot para el admin que lo pulsa. Así distingues un aviso que nunca salió de uno que tu cliente de Matrix deja en silencio' },
          { en: 'The Matrix settings, now called "Matrix chat" in the menu of a workspace and of Administration, show the bot the same way in both: its ID, whose it is (the workspace\x27s own or the installation\x27s, used by every workspace without its own) and its Matrix server, or that there is none. When a workspace\x27s own bot is the same account as the installation\x27s, it says so', es: 'Los ajustes de Matrix, que ahora se llaman "Chat de Matrix" en el menú del workspace y en el de Administración, enseñan el bot igual en los dos: su ID, de quién es (propio del workspace o de la instalación, el que usan los workspaces sin bot propio) y su servidor de Matrix, o que no hay ninguno. Si el bot propio de un workspace es la misma cuenta que el de la instalación, lo dice' },
          { en: 'Mentions in the comment text a room notice quotes read as @Name, as in emails, instead of showing their raw markup', es: 'Las menciones en el texto de un comentario que cita un aviso de sala se leen como @Nombre, igual que en los correos, en vez de mostrar su marcado interno' },
        ],
      },
      {
        title: { en: 'Email rules', es: 'Reglas de correo' },
        features: [
          { en: 'A ticket that came in by email shows in its Activity how many email rules were checked and which matched, each with what it did (the status it set included) and whether it stopped the rules below; or that none matched', es: 'Un ticket que entró por correo muestra en su Actividad cuántas reglas de correo se revisaron y cuáles coincidieron, cada una con lo que hizo (incluido el estado que puso) y si paró las reglas de debajo; o que no coincidió ninguna' },
          { en: 'A rule that resolves tickets without telling the agents says, under that option, that its Notify action still tells the people it names. It now reaches the assignee and the followers it names too, who would otherwise hear nothing of those tickets', es: 'Una regla que resuelve tickets sin avisar a los agentes dice, bajo esa opción, que su acción Avisar sigue avisando a quien nombra. Ahora también llega a la persona asignada y a los seguidores que nombra, que si no no se enterarían de esos tickets' },
          { en: 'A new "Notifications" action says who is told of the ticket an email opens, and of what. It has two parts, Customers and Agents, each with the same choices: All, None, or Select, where you tick the events that are notified (for agents: new ticket, customer reply, agent comment, assignment, mention, status change, reopening, transfer request, missed SLA target; for customers: the confirmation, replies, status changes, reopening and the satisfaction survey). Unless it is None, you also tick the ways: in the app and by email for customers; in the app, by email, in their own chat and in the chat rooms for agents. The ticket stays like that until somebody changes it on the ticket, where "Customer notices" and the new "Agent notices" show the same choices. A Notify action always tells the people it names, and the ticket\x27s Activity names the rule. "Do not email the sender" for only its ticket is now part of this action, and existing rules keep doing exactly what they did; the other choice is now "Never email this sender"', es: 'Una acción nueva, "Avisos", dice a quién se avisa del ticket que abre un correo, y de qué. Tiene dos partes, Clientes y Agentes, cada una con las mismas opciones: Todos, Ninguno o Seleccionar, donde marcas los eventos de los que se avisa (para agentes: ticket nuevo, respuesta del cliente, comentario de un agente, asignación, mención, cambio de estado, reapertura, solicitud de transferencia y SLA incumplido; para clientes: la confirmación, las respuestas, los cambios de estado, la reapertura y la encuesta de satisfacción). Salvo en Ninguno, marcas también las vías: en la aplicación y por correo para clientes; en la aplicación, por correo, en su chat personal y en las salas de chat para agentes. El ticket queda así hasta que alguien lo cambie en el propio ticket, donde "Avisos al cliente" y el nuevo "Avisos a agentes" muestran las mismas opciones. Una acción Avisar siempre avisa a quien nombra, y la Actividad del ticket nombra la regla. "No escribir al remitente" solo para su ticket forma parte ahora de esta acción, y las reglas que ya existían siguen haciendo exactamente lo mismo; la otra opción es ahora "No escribir nunca a este remitente"' },
        ],
      },
      {
        title: { en: 'Settings', es: 'Ajustes' },
        features: [
          { en: 'Administrators hear of every update of their installation by email, in the app and on Matrix: when it starts (the app may not answer for a minute or two), when it is all in, and when it fails and why (it does not build, it did not start and the previous version came back…). The update scripts (update.sh, the automatic updates, the cloud deploy) tell the backend themselves; a Docker installation hears that it was updated when the backend starts on the new version. Each one is a kind of notice in Settings → Notifications. The system log keeps them too, failures as errors, and every new version the backend starts on, even when nobody was told or it was updated by hand', es: 'Los administradores se enteran de cada actualización de su instalación por correo, en la aplicación y por Matrix: cuando empieza (la aplicación puede no responder uno o dos minutos), cuando termina y cuando falla y por qué (no compila, no arrancó y volvió la versión anterior…). Los scripts de actualización (update.sh, las actualizaciones automáticas, el despliegue del cloud) avisan al backend por su cuenta; una instalación con Docker se entera de que se actualizó cuando el backend arranca con la versión nueva. Cada uno es un tipo de aviso en Ajustes → Notificaciones. El registro del sistema también los guarda, los fallos como errores, y cada versión nueva con la que arranca el backend, aunque no se avisara a nadie o se actualizara a mano' },
          { en: 'After an update, tabs already open move to the new version on their own at the next change of screen, without having to reload the page', es: 'Tras una actualización, las pestañas ya abiertas pasan solas a la versión nueva en el siguiente cambio de pantalla, sin tener que recargar la página' },
          { en: 'A new self-hosted installation no longer starts with the admin@admin.com account and a default password: ADMIN_EMAIL and ADMIN_PASSWORD are required to create the first system administrator, and once there is one they are no longer read, so changing its email or password never brings the old account back', es: 'Una instalación propia nueva ya no arranca con la cuenta admin@admin.com y una contraseña por defecto: ADMIN_EMAIL y ADMIN_PASSWORD son obligatorias para crear el primer administrador del sistema y, en cuanto lo hay, ya no se leen, así que cambiar su correo o su contraseña nunca hace volver la cuenta anterior' },
          { en: 'In the logs, an email not sent because there is no mail server links to the page where it is set up', es: 'En los registros, un correo que no se envió por no haber servidor de correo enlaza a la página donde se configura' },
          { en: 'Settings → General shows the workspace\x27s slug as a fixed value with a "Change" button and its own save, apart from the name and description, so it is clear it can be changed but not removed: every workspace has one, even on a custom domain where it never shows', es: 'Ajustes → General muestra el slug del workspace como un dato fijo con un botón "Cambiar" y su propio guardado, aparte del nombre y la descripción, para que quede claro que se puede cambiar pero no quitar: todo workspace tiene uno, también en un dominio propio, donde nunca aparece' },
        ],
      },
      {
        title: { en: 'Audit log', es: 'Registro de auditoría' },
        features: [
          { en: 'Using the AI is now in the audit log: who asked to improve or translate a ticket\x27s description, with which provider and model and how much text (or that a result already made was handed out again), and who shared, stopped sharing or removed a result. The text and the answer are never kept there', es: 'El uso de la IA ya queda en el registro de auditoría: quién pidió mejorar o traducir la descripción de un ticket, con qué proveedor y modelo y cuánto texto (o que se reutilizó un resultado ya hecho), y quién compartió, dejó de compartir o quitó un resultado. El texto y la respuesta nunca se guardan ahí' },
          { en: 'Each entry of the audit log and the system logs links to what it is about: a ticket or a person opens directly, and anything else opens where it is managed (departments, webhooks, email rules, settings…). An email or a satisfaction rating opens its ticket, and the person who did it opens their page. The link shows only where the reader is allowed to go', es: 'Cada entrada del registro de auditoría y de los logs de sistema enlaza a lo que afecta: un ticket o una persona se abren directamente, y lo demás se abre donde se gestiona (departamentos, webhooks, reglas de correo, ajustes…). Un correo o una valoración abren su ticket, y quien lo hizo abre su ficha. El enlace solo sale donde quien lee tiene acceso' },
        ],
      },
      {
        title: { en: 'Tickets', es: 'Tickets' },
        features: [
          { en: 'Opening a ticket that does not exist, was deleted or is out of reach says so, with a way back to the tickets (and to Deleted Items for administrators), instead of leaving the page blank', es: 'Abrir un ticket que no existe, se eliminó o ya no está a tu alcance lo dice, con un botón para volver a los tickets (y a Eliminados para los administradores), en vez de dejar la página en blanco' },
          { en: 'Tickets and replies sent from the customer portal keep their paragraphs and line breaks when your agents read them, also those already sent, and editing them no longer joins them into one line', es: 'Los tickets y las respuestas que llegan desde el portal del cliente conservan sus párrafos y saltos de línea cuando los leen tus agentes, también los que ya estaban enviados, y editarlos ya no los junta en una sola línea' },
          { en: 'Accepting a ticket transfer is now told like any other assignment: Matrix rooms announce who has the ticket, the ticket.assigned webhook goes out and open ticket lists update. The person who asked for the transfer still hears only that it was accepted', es: 'Aceptar un traspaso de ticket se comunica ahora como cualquier otra asignación: las salas de Matrix anuncian quién tiene el ticket, sale el webhook ticket.assigned y las listas de tickets abiertas se actualizan. Quien pidió el traspaso solo recibe, como antes, que se aceptó' },
          { en: 'An email that arrives without a Message-ID header (some monitoring tools and scripts send them so) opens one ticket, instead of a new one each time the mailbox is checked', es: 'Un correo que llega sin cabecera Message-ID (algunas herramientas de monitorización y scripts los envían así) abre un solo ticket, en vez de uno nuevo cada vez que se revisa el buzón' },
          { en: 'An email an agent forwards to a mailbox opens the ticket of whoever wrote it: they are its requester (a contact is created if needed), the agent is the one who registered it and has it assigned, unless an email rule assigns someone else. The title, text, date and files are the original email\x27s, and what the agent wrote above the forward is kept as an internal note. Forwards written inline (Gmail, Outlook, Apple Mail, Thunderbird, in several languages) and forwards as an attachment are both read. Only forwards the mail server confirms come from the agent are taken this way (DMARC or a DKIM signature of their domain), so nobody can do it by writing an agent\x27s address; a customer forwarding someone else\x27s email still opens it as their own', es: 'Un correo que un agente reenvía a un buzón abre el ticket de quien lo escribió: esa persona es la solicitante (se crea el contacto si hace falta) y el agente queda como quien lo registró y lo tiene asignado, salvo que una regla de correo asigne a otra persona. El título, el texto, la fecha y los archivos son los del correo original, y lo que el agente escribió encima del reenvío se guarda como nota interna. Se leen tanto los reenvíos en línea (Gmail, Outlook, Apple Mail, Thunderbird, en varios idiomas) como los reenvíos como adjunto. Solo se toman así los reenvíos que el servidor de correo confirma que vienen del agente (DMARC o una firma DKIM de su dominio), así que nadie puede hacerlo escribiendo la dirección de un agente; un cliente que reenvía el correo de otra persona sigue abriéndolo a su nombre' },
          { en: 'Improving or translating a ticket\x27s description with AI is now yours alone: only you see the result, and it stays there for you until the description changes. "Share with the agents" shows it to everyone who handles the ticket, and someone who asks for the same then gets it at once, without a new AI call or counting toward the AI limit. "Use as description" turns it into the description as an edit, kept in its history. Customers never see AI results. Results already saved on tickets are kept as shared ones. The API\x27s ticket no longer has the aiCache field', es: 'Mejorar o traducir la descripción de un ticket con IA ahora es solo tuyo: solo tú ves el resultado, y sigue ahí para ti hasta que cambie la descripción. "Compartir con los agentes" lo muestra a todos los que llevan el ticket, y quien pida lo mismo lo recibe al momento, sin otra llamada a la IA ni contar para el límite de IA. "Usar como descripción" lo convierte en la descripción como una edición, que queda en su historial. Los clientes nunca ven los resultados de la IA. Los resultados que ya estaban guardados en los tickets se conservan como compartidos. El ticket del API ya no tiene el campo aiCache' },
          { en: 'Internal notes: beside Reply, agents can write a note on a ticket that only the agents with access to it read. The customer never sees it, in the app or the portal, gets no email about it, and its files stay hidden from them too. A note does not count as an answer (no first response, no status change on its own) and is shown in yellow so it is never taken for a reply. The API marks it with internal, and webhooks never send it', es: 'Notas internas: junto a Responder, los agentes pueden escribir en un ticket una nota que solo leen los agentes con acceso a él. El cliente nunca la ve, ni en la aplicación ni en el portal, no recibe ningún correo por ella y tampoco ve sus archivos. Una nota no cuenta como respuesta (ni primera respuesta ni cambio de estado por sí sola) y se muestra en amarillo para no confundirla con una respuesta. La API la marca con internal y los webhooks nunca la envían' },
          { en: 'The arrow beside Send offers the same statuses as Change status, the ticket\x27s own included and marked as current, so a reply can also be sent as waiting on the customer or as discarded. Discarding asks why, as changing the status does; the API takes the reason as discardReason', es: 'La flecha junto a Enviar ofrece los mismos estados que Cambiar estado, el del ticket incluido y marcado como actual, así que una respuesta también se puede enviar como en espera del cliente o como descartada. Descartar pide el motivo, igual que al cambiar el estado; la API lo recibe como discardReason' },
        ],
      },
      {
        title: { en: 'Organizations', 'en-GB': 'Organisations', es: 'Organizaciones' },
        features: [
          { en: 'The people of an organization show in its editor as in the other lists: with their photo and role, columns you can move, resize, hide and sort, a search once there are ten or more, a link to each person, and a confirmation before taking someone out. Opening it from a "No reference" tag starts in the Reference field', 'en-GB': 'The people of an organisation show in its editor as in the other lists: with their photo and role, columns you can move, resize, hide and sort, a search once there are ten or more, a link to each person, and a confirmation before taking someone out. Opening it from a "No reference" tag starts in the Reference field', es: 'Las personas de una organización aparecen en su editor como en el resto de listas: con su foto y su rol, columnas que se mueven, se redimensionan, se ocultan y se ordenan, un buscador a partir de diez, un enlace a cada persona y una confirmación antes de quitar a alguien. Al abrirlo desde la etiqueta «Sin referencia» empieza en el campo Referencia' },
          { en: 'Creating an organization is a wizard in three numbered steps: its details, its logo and icon, and its members, all saved at the end. The internal notes written while creating it are now kept', 'en-GB': 'Creating an organisation is a wizard in three numbered steps: its details, its logo and icon, and its members, all saved at the end. The internal notes written while creating it are now kept', es: 'Crear una organización es un asistente de tres pasos numerados: sus datos, su logo e icono, y sus miembros, todo guardado al final. Las notas internas escritas al crearla ahora se guardan' },
          { en: 'Organizations can have an icon besides their logo: a square image shown next to their name in the list. Workspace exports carry it', 'en-GB': 'Organisations can have an icon besides their logo: a square image shown next to their name in the list. Workspace exports carry it', es: 'Las organizaciones pueden tener un icono además del logo: una imagen cuadrada que se muestra junto a su nombre en la lista. Las exportaciones del workspace lo incluyen' },
        ],
      },
      {
        title: { en: 'Layout', es: 'Diseño' },
        features: [
          { en: 'Pages use the width of the screen: a ticket\x27s description and comments fill their card, long ticket titles wrap instead of being cut, and settings with tables, a person\x27s page, the changelog, web analytics and the API documentation are no longer held to a narrow column. Forms stay narrow so they read easily', es: 'Las páginas usan el ancho de la pantalla: la descripción y los comentarios de un ticket llenan su tarjeta, los títulos largos pasan a varias líneas en lugar de cortarse, y los ajustes con tablas, la ficha de una persona, el changelog, la analítica web y la documentación de la API ya no quedan en una columna estrecha. Los formularios siguen estrechos para leerse bien' },
          { en: 'In tables, dragging a column moves the whole column, its cells included, and the others make way. A column narrowed a lot no longer jumps when you grab its border again: each one keeps exactly the width you gave it', es: 'En las tablas, al arrastrar una columna se mueve la columna entera, con sus celdas, y las demás se apartan. Una columna muy estrechada ya no salta al volver a coger su borde: cada una mide exactamente lo que le diste' },
          { en: 'Every logo and icon you upload (workspace, installation and organization) says the size and proportion it should have for where it is shown. Creating a workspace and the first steps after signing up show the same numbered steps', 'en-GB': 'Every logo and icon you upload (workspace, installation and organisation) says the size and proportion it should have for where it is shown. Creating a workspace and the first steps after signing up show the same numbered steps', es: 'Cada logo e icono que se sube (del workspace, de la instalación y de las organizaciones) dice el tamaño y la proporción que debe tener para donde se muestra. Crear un workspace y los primeros pasos tras registrarse muestran los mismos pasos numerados' },
        ],
      },
    ],
  },
  {
    version: '1.43.0',
    date: '2026-12-09',
    categories: [
      {
        title: { en: 'AI', es: 'IA' },
        features: [
          { en: 'After updating, the AI stays off until it is chosen in Administration → Settings → AI: the AI_API_KEY, AI_BASE_URL and AI_MODEL variables are no longer read, so they can be removed', es: 'Tras actualizar, la IA queda apagada hasta elegirla en Administración → Ajustes → IA: las variables AI_API_KEY, AI_BASE_URL y AI_MODEL ya no se leen, así que se pueden quitar' },
          { en: 'Choose the AI that improves and translates replies in Administration → Settings → AI: Anthropic (Claude), OpenAI, Google Gemini, Groq, Mistral, OpenRouter, Ollama or any other OpenAI-compatible server, with its model and key. It applies at once, with no restart', es: 'Elige la IA que mejora y traduce las respuestas en Administración → Ajustes → IA: Anthropic (Claude), OpenAI, Google Gemini, Groq, Mistral, OpenRouter, Ollama o cualquier otro servidor compatible con OpenAI, con su modelo y su clave. Se aplica al momento, sin reiniciar' },
          { en: 'Test connection tries the provider before saving and says in plain words what is wrong: a rejected key, an unknown model, no credit left or an unreachable server', es: 'Probar conexión prueba el proveedor antes de guardar y dice con claridad qué falla: una clave rechazada, un modelo que no existe, sin saldo o un servidor al que no se llega' },
          { en: 'The key is saved encrypted, never shown again, and only used with the provider and address it was saved for. Every change and test is in the audit log', es: 'La clave se guarda cifrada, no se vuelve a mostrar y solo se usa con el proveedor y la dirección para los que se guardó. Cada cambio y cada prueba quedan en el registro de auditoría' },
          { en: 'Works with the newest Claude models, which refused the requests Improve and Translate used to send', es: 'Funciona con los modelos más recientes de Claude, que rechazaban las peticiones que enviaban Mejorar y Traducir' },
          { en: 'Once the key is typed, the model field suggests the provider\x27s own models as you type, so there is no name to look up or mistype. Any other name can still be written', es: 'En cuanto escribes la clave, el campo del modelo sugiere los modelos del propio proveedor mientras escribes, así que no hay que buscar el nombre ni arriesgarse a una errata. Se puede seguir escribiendo cualquier otro nombre' },
          { en: 'The result of Improve and Translate on a ticket\x27s description keeps its formatting, instead of showing HTML code', es: 'El resultado de Mejorar y Traducir en la descripción de un ticket conserva su formato, en lugar de mostrar código HTML' },
          { en: 'Administration → AI usage and prices shows, month by month, how much each workspace and each person used the AI and what it cost, with search, sortable columns and filters by feature and model. Open a workspace to see its people', es: 'Administración → Consumo y precios de IA muestra, mes a mes, cuánto usó la IA cada workspace y cada persona y lo que costó, con buscador, columnas ordenables y filtros por función y modelo. Abre un workspace para ver a su gente' },
          { en: 'The cost is estimated with each model\x27s published price, shown in the AI settings, where you can set your own (a negotiated rate, or zero for a model on your own server). Each call keeps the price it was made at. Prices come with each update, and can also be refreshed daily from the public list. Administration → AI usage and prices → Prices lists every model\x27s price and says where it comes from', es: 'El coste se estima con el precio publicado de cada modelo, que se ve en los ajustes de IA, donde puedes fijar el tuyo (una tarifa negociada, o cero para un modelo en tu propio servidor). Cada llamada conserva el precio con el que se hizo. Los precios llegan con cada actualización, y también se pueden actualizar a diario desde la lista pública. Administración → Consumo y precios de IA → Precios muestra el precio de cada modelo y de dónde sale' },
          { en: 'Workspace settings → AI usage shows the workspace\x27s administrators how much each person used Improve and Translate each month', es: 'Ajustes del workspace → Consumo de IA muestra a sus administradores cuánto usó cada persona Mejorar y Traducir cada mes' },
        ],
      },
      {
        title: { en: 'Administration', es: 'Administración' },
        features: [
          { en: 'Administration → Users has a search by name or email, a filter for active, inactive or administrators, sortable columns and pages, so it opens quickly with thousands of people', es: 'Administración → Usuarios tiene un buscador por nombre o correo, un filtro de activos, inactivos o administradores, columnas ordenables y páginas, así que abre rápido aunque haya miles de personas' },
          { en: 'Adding a member to a workspace finds the person as you type their name or email, instead of a list of everyone', es: 'Al añadir un miembro a un workspace, la persona se encuentra escribiendo su nombre o correo, en lugar de en una lista con todo el mundo' },
          { en: 'Administration → Workspaces has a search by name, domain or owner, a filter for active or suspended, sortable members and tickets, and pages', es: 'Administración → Espacios tiene un buscador por nombre, dominio o dueño, un filtro de activos o suspendidos, miembros y tickets ordenables, y páginas' },
          { en: 'System administrators see every workspace on the dashboard and in the workspace switcher: theirs first, then the others with a search, ready to open without joining', es: 'Los administradores del sistema ven todos los espacios en el dashboard y en el selector: primero los suyos y después los demás con un buscador, listos para abrir sin unirse' },
          { en: 'Deleted items filters by workspace as you type its name, instead of a list of every workspace', es: 'Elementos eliminados filtra por espacio escribiendo su nombre, en lugar de en una lista con todos' },
          { en: 'Long lists (logs, audit, tickets, deleted items, users, AI usage and prices) let you type the page to go to', es: 'Las listas largas (registros, auditoría, tickets, elementos borrados, usuarios, consumo y precios de IA) permiten escribir la página a la que ir' },
          { en: 'Open Helpdesk, its backend and its client now share one version number: 1.43.0 is backend 1.43.0 and client 1.43.0. Until 1.42.0 the components had numbers of their own, lower than the product', es: 'Open Helpdesk, su backend y su client comparten ahora un solo número de versión: la 1.43.0 es backend 1.43.0 y client 1.43.0. Hasta la 1.42.0 los componentes tenían números propios, más bajos que el del producto' },
          { en: 'An installation following the development branch shows what it runs as development work after the latest release, such as 1.44.0-dev.12, marked as experimental in Administration → Updates; the updater lists the new changes, with a link to read them in full', es: 'Una instalación que sigue la rama de desarrollo muestra lo que ejecuta como trabajo en desarrollo posterior a la última release, por ejemplo 1.44.0-dev.12, marcado como experimental en Administración → Actualizaciones; el actualizador lista los cambios nuevos, con un enlace para leerlos completos' },
          { en: 'Self-hosted installations following the development branch can update themselves every few minutes with autoupdate.sh: each change is built aside first, the database is copied before changes to it, and if the update does not start the previous version comes back on its own', es: 'Las instalaciones propias que siguen la rama de desarrollo pueden actualizarse solas cada pocos minutos con autoupdate.sh: cada cambio se compila aparte primero, la base de datos se copia antes de cambiarla y, si la actualización no arranca, vuelve sola la versión anterior' },
        ],
      },
      {
        title: { en: 'Members and contacts', es: 'Miembros y contactos' },
        features: [
          { en: 'Members and Contacts have a search by name or email, filters (role and suspended on Members; organization, origin and stopped emails on Contacts), sortable columns and pages, so they open quickly with thousands of contacts', 'en-GB': 'Members and Contacts have a search by name or email, filters (role and suspended on Members; organisation, origin and stopped emails on Contacts), sortable columns and pages, so they open quickly with thousands of contacts', es: 'Miembros y Contactos tienen un buscador por nombre o correo, filtros (rol y suspendidos en Miembros; organización, origen y correos parados en Contactos), columnas ordenables y páginas, así que abren rápido aunque haya miles de contactos' },
          { en: 'Every place where you choose people finds them as you type and suggests the first ones as it opens: assignee, followers and transfer, department agents, organization members, opening a ticket on behalf of a customer, email rules and reopening a ticket', 'en-GB': 'Every place where you choose people finds them as you type and suggests the first ones as it opens: assignee, followers and transfer, department agents, organisation members, opening a ticket on behalf of a customer, email rules and reopening a ticket', es: 'Todos los sitios donde eliges personas las encuentran mientras escribes y sugieren las primeras al abrirse: asignado, seguidores y traspaso, agentes de departamento, miembros de organizaciones, abrir un ticket en nombre de un cliente, reglas de correo y reabrir un ticket' },
          { en: 'Suspended members are no longer offered to assign, to notify from an email rule or to mention', es: 'A los miembros suspendidos ya no se les ofrece para asignar, avisar desde una regla de correo ni mencionar' },
          { en: 'An organization can include people of your team, such as a customer\x27s in-house technician; they show with their role', 'en-GB': 'An organisation can include people of your team, such as a customer\x27s in-house technician; they show with their role', es: 'Una organización puede incluir a gente de tu equipo, como el técnico interno de un cliente; aparecen con su rol' },
          { en: 'Inviting someone who is already a member or already invited says so for each address when you send, and keeps only those addresses open, each with its reason', es: 'Al invitar a alguien que ya es miembro o ya está invitado se dice en cada dirección al enviar, y solo quedan abiertas esas direcciones, cada una con su motivo' },
        ],
      },
      {
        title: { en: 'Tickets', es: 'Tickets' },
        features: [
          { en: 'Typing @ suggests the ticket\x27s people first, and finds anyone in your team as you type the name; each person shows on one line with their email, so two people with the same name are easy to tell apart', es: 'Al escribir @ se sugiere primero a la gente del ticket, y se encuentra a cualquiera de tu equipo mientras escribes el nombre; cada persona sale en una línea con su correo, así se distingue a dos que se llamen igual' },
          { en: 'Add follower can also add a contact, for instance a customer\x27s colleague, with a warning that they will be able to read the whole ticket', es: 'Añadir seguidor también permite añadir a un contacto, por ejemplo un compañero del cliente, con un aviso de que podrá leer el ticket entero' },
          { en: 'Customers no longer see the email addresses of a ticket\x27s followers or of your team; only your team sees them', es: 'Los clientes ya no ven las direcciones de correo de los seguidores de un ticket ni las de tu equipo; solo las ve tu equipo' },
          { en: 'New Last updated column in the ticket list, sortable: when a person last did something on the ticket (answered, edited, changed its status or assignee, attached a file), the same date the ticket shows as its last activity. The API returns it as lastActivityAt and can sort by it', es: 'Nueva columna Última actualización en la lista de tickets, ordenable: cuándo hizo algo una persona en el ticket por última vez (responder, editar, cambiar su estado o asignación, adjuntar un archivo), la misma fecha que el ticket muestra como su última actividad. La API la devuelve como lastActivityAt y puede ordenar por ella' },
        ],
      },
      {
        title: { en: 'Matrix', es: 'Matrix' },
        features: [
          { en: 'Matrix notices now notify like any other message, on the phone too: they were sent as bot notices, which Matrix apps keep silent, mentions included. This also covers the personal notices and the room test', es: 'Los avisos de Matrix notifican ahora como cualquier otro mensaje, también en el móvil: se enviaban como avisos de bot, que las apps de Matrix silencian, menciones incluidas. Vale también para los avisos personales y la prueba de la sala' },
          { en: 'A ticket\'s later notices, and its attachments, arrive in the room as replies to its first notice instead of inside a thread, so they are seen without opening the thread', es: 'Los avisos siguientes de un ticket, y sus adjuntos, llegan a la sala como respuestas a su primer aviso en vez de dentro de un hilo, así que se ven sin abrir el hilo' },
        ],
      },
      {
        title: { en: 'Notifications', es: 'Notificaciones' },
        features: [
          { en: 'You now also hear about what you do yourself on a ticket (a status you change, a comment you write, a ticket you take or open), in the app, by email and on Matrix. A new "My own actions" row in your notification settings turns it off for each channel', es: 'Ahora también te enteras de lo que haces tú en un ticket (un estado que cambias, un comentario que escribes, un ticket que tomas o abres), en la app, por email y en Matrix. Una fila nueva, "Mis propias acciones", en tus ajustes de notificaciones lo apaga en cada canal' },
          { en: 'Every channel you have set up is now on for every notice until you turn it off: the email rule notices (a rule that names you, a ticket left unassigned) also reach you on Matrix', es: 'Cada canal que tienes configurado está ahora encendido para todos los avisos hasta que lo apagues: los avisos de las reglas de correo (una regla que te nombra, un ticket que queda sin asignar) también te llegan por Matrix' },
        ],
      },
      {
        title: { en: 'Portal', es: 'Portal' },
        features: [
          { en: 'New look for the request page: language and Sign in at the top, a wider form with name and email side by side, department and custom fields above the subject, so the whole form fits on a laptop screen', es: 'Nuevo aspecto de la página de solicitudes: idioma e Iniciar sesión arriba, un formulario más ancho con nombre y correo en la misma fila, departamento y campos personalizados encima del asunto, para que el formulario entero quepa en la pantalla de un portátil' },
        ],
      },
      {
        title: { en: 'Workspace', es: 'Workspace' },
        features: [
          { en: 'On its own domain the addresses are short, with no workspace slug: the portal at the root (helpdesk.yourcompany.com, /kb) and the tickets and settings right after it (/tickets/123, /settings/general). Emails and chat notices link there, and older links keep working', es: 'En su dominio propio las direcciones son cortas, sin el slug del workspace: el portal en la raíz (helpdesk.tuempresa.com, /kb) y los tickets y ajustes justo detrás (/tickets/123, /settings/general). Los correos y los avisos de chat enlazan ahí, y los enlaces anteriores siguen funcionando' },
          { en: 'New email rule action "Add comment": the new ticket gets an automatic message with the rule\x27s text, from the workspace and not from a person. The customer receives it as a reply, unless the rule stops the ticket\x27s emails', es: 'Nueva acción de las reglas de email "Añadir comentario": el ticket nuevo recibe un mensaje automático con el texto de la regla, del workspace y no de una persona. Al cliente le llega como respuesta, salvo que la regla pare los correos del ticket' },
          { en: 'An email rule that sets the organization now sets it on the ticket only: the sender joins an organization only when their email is of its domain', 'en-GB': 'An email rule that sets the organisation now sets it on the ticket only: the sender joins an organisation only when their email is of its domain', es: 'Una regla de email que pone la organización ahora la pone solo en el ticket: el remitente entra en una organización solo si su correo es de su dominio' },
          { en: 'Typing @ no longer shows anyone\x27s email: a customer shows their organization beside the name. After the ticket\x27s people come the contacts of its organization, then the rest of the team', 'en-GB': 'Typing @ no longer shows anyone\x27s email: a customer shows their organisation beside the name. After the ticket\x27s people come the contacts of its organisation, then the rest of the team', es: 'Al escribir @ ya no se muestra el correo de nadie: un cliente lleva su organización al lado del nombre. Tras la gente del ticket salen los contactos de su organización, y luego el resto del equipo' },
          { en: 'While a custom domain stops pointing here, emails and notices link to the installation\x27s own address, and go back to the domain once it works again', es: 'Mientras un dominio propio deja de apuntar aquí, los correos y avisos enlazan a la dirección de la instalación, y vuelven al dominio en cuanto funciona de nuevo' },
          { en: 'The customer portal and ticket pages show the workspace logo above its name, and "Powered by Open Helpdesk" links to the project\x27s site', es: 'El portal y la página del ticket del cliente muestran el logo del workspace encima de su nombre, y "Powered by Open Helpdesk" enlaza a la web del proyecto' },
          { en: 'A custom domain belongs to one workspace only: the one that verifies it. If its DNS stops pointing here, or the workspace is deleted, the next one to prove it takes it over, and the first one\x27s admins are told', es: 'Un dominio propio pertenece a un solo workspace: el que lo verifica. Si su DNS deja de apuntar aquí, o el workspace se borra, el siguiente que lo demuestre se lo queda, y se avisa a los admins del primero' },
          { en: 'Its admins can change the workspace name and its slug (the part of its links after /workspaces/) in Settings → General, once every 30 days. Old links (emails, the portal, the widget on your website) keep working and lead to the new one', es: 'Sus admins pueden cambiar el nombre del workspace y su slug (la parte de sus enlaces tras /workspaces/) en Ajustes → General, una vez cada 30 días. Los enlaces antiguos (correos, el portal, el widget de tu web) siguen funcionando y llevan al nuevo' },
        ],
      },
      {
        title: { en: 'Email rules', es: 'Reglas de correo' },
        features: [
          { en: 'Set Status can resolve the ticket as it arrives, for notices that need no action. You choose whether those tickets count in the reports and whether the team is told about them; if one is reopened, it counts from then on', es: 'Poner estado puede resolver el ticket al llegar, para avisos que no necesitan nada. Eliges si esos tickets cuentan en los informes y si se avisa al equipo; si se reabre alguno, cuenta desde entonces' },
        ],
      },
      {
        title: { en: 'Interface', es: 'Interfaz' },
        features: [
          { en: 'Arrange every table your way: drag a column\'s right border to make it wider or narrower (double-click it to fit the content), hide or show columns from the columns button at the end of the header, and drag headers to change the order. It is kept for your account, on any browser or device, and Reset columns puts the table back as it was', es: 'Organiza cada tabla a tu gusto: arrastra el borde derecho de una columna para ensancharla o estrecharla (doble clic para ajustarla al contenido), oculta o muestra columnas con el botón de columnas al final de la cabecera y arrastra las cabeceras para cambiar el orden. Se guarda en tu cuenta, en cualquier navegador o dispositivo, y Restablecer columnas deja la tabla como estaba' },
          { en: 'The dashboard lists your workspaces newest first', es: 'El dashboard muestra tus workspaces del más nuevo al más antiguo' },
          { en: 'When a page cannot load, it says why in plain words (no connection, the server out of reach, or a fault of the app) and what to do, with technical details to copy and send to support', es: 'Cuando una página no puede cargar, dice por qué con palabras claras (sin conexión, el servidor no responde o un fallo de la aplicación) y qué hacer, con detalles técnicos para copiar y enviar a soporte' },
          { en: 'On the sign-in page the language selector sits above the box, so a wide logo keeps its room', es: 'En la página de inicio de sesión el selector de idioma va encima del recuadro, así un logo ancho conserva su espacio' },
          { en: 'The organization form puts the name and its short reference side by side, with the explanation across the whole width', 'en-GB': 'The organisation form puts the name and its short reference side by side, with the explanation across the whole width', es: 'El formulario de organización pone el nombre y su referencia corta en la misma fila, con la explicación a todo el ancho' },
          { en: 'Every table sorts the same way: click anywhere on a column header, with a pointer and an arrow showing the order, also from the keyboard', es: 'Todas las tablas se ordenan igual: clic en cualquier parte de la cabecera de una columna, con la mano y una flecha que indica el orden, también con el teclado' },
        ],
      },
      {
        title: { en: 'Audit log', es: 'Registro de auditoría' },
        features: [
          { en: 'The User filter finds anyone who did something in the workspace as you type, also people who have left it, marked as former members', es: 'El filtro Usuario encuentra mientras escribes a cualquiera que haya hecho algo en el workspace, también a quien ya no está, marcado como ex miembro' },
        ],
      },
      {
        title: { en: 'API', es: 'API' },
        features: [
          { en: 'GET /api/v1/members now returns pages ({ items, total, page, limit }), like organizations, with search by name or email and a role filter. The key\x27s owner must be able to see the members. Integrations that read it as a list need to change', 'en-GB': 'GET /api/v1/members now returns pages ({ items, total, page, limit }), like organisations, with search by name or email and a role filter. The key\x27s owner must be able to see the members. Integrations that read it as a list need to change', es: 'GET /api/v1/members ahora devuelve páginas ({ items, total, page, limit }), como las organizaciones, con búsqueda por nombre o correo y filtro por rol. El dueño de la clave tiene que poder ver los miembros. Las integraciones que lo leían como una lista tienen que cambiar' },
        ],
      },
    ],
  },
  {
    version: '1.42.0',
    date: '2026-12-03',
    categories: [
      {
        title: { en: 'Email', es: 'Correo' },
        features: [
          { en: 'No more replies to made-up addresses: before any email is sent, recipients whose domain cannot receive email are left out, so a ticket opened by spam or phishing from an invented domain no longer sends a confirmation that only bounces back. If the domain cannot be checked at that moment, the email is sent as before', es: 'Se acabaron las respuestas a direcciones inventadas: antes de enviar cualquier correo se quitan los destinatarios cuyo dominio no puede recibir correo, así que un ticket abierto por spam o phishing desde un dominio inventado ya no envía una confirmación que solo vuelve rebotada. Si en ese momento no se puede comprobar el dominio, el correo se envía como siempre' },
          { en: 'It applies to every email, whether it goes out through the installation\'s server, a workspace\'s or an address\'s own, and the installation administrator can turn it off in the installation\'s email settings', es: 'Se aplica a todos los correos, salgan por el servidor de la instalación, el de un workspace o el de una dirección, y el administrador de la instalación puede desactivarlo en los ajustes de correo de la instalación' },
          { en: 'The audit log shows an email left out this way as Email Not Sent, with the reason, and an invitation to an address whose domain cannot receive email says so, so a typo is easy to spot', es: 'El registro de auditoría muestra el correo omitido así como Correo no enviado, con el motivo, y una invitación a una dirección cuyo dominio no puede recibir correo lo dice, así que una errata se detecta enseguida' },
        ],
      },
      {
        title: { en: 'Tickets', es: 'Tickets' },
        features: [
          { en: 'The comment box no longer covers the comments while you write: it stays at the bottom of the screen only while closed, and if you scroll up while writing, a bar takes you back to your comment', es: 'La caja de comentarios ya no tapa los comentarios mientras escribes: se queda fija abajo solo mientras está cerrada, y si subes mientras escribes, una barra te devuelve a tu comentario' },
          { en: 'The people in the ticket sidebar line up in one column, each on a single line', es: 'Las personas en el lateral del ticket se alinean en una columna, cada una en una sola línea' },
          { en: 'The audit log names the agent who opened a ticket on a customer\x27s behalf as its author, and the customer apart', es: 'El registro de auditoría muestra como autor al agente que abrió un ticket en nombre de un cliente, y al cliente aparte' },
        ],
      },
      {
        title: { en: 'Administration', es: 'Administración' },
        features: [
          { en: 'Installation administrators can suspend a workspace, with a reason, from Administration → Workspaces. While suspended, its app, portal, knowledge base, API keys and mailboxes stop, and it sends no email, webhook or notice. Nothing is deleted, and reactivating it brings everything back', es: 'Los administradores de la instalación pueden suspender un workspace, con un motivo, desde Administración → Workspaces. Mientras está suspendido se detienen su aplicación, portal, base de conocimiento, claves de API y buzones, y no envía correos, webhooks ni avisos. No se borra nada, y al reactivarlo vuelve todo' },
          { en: 'Its members see a screen that says the workspace is suspended and why, and it is marked in their list of workspaces. Its portal, help center and ticket links, on its custom domain too, only say they are temporarily unavailable, without its branding', 'en-GB': 'Its members see a screen that says the workspace is suspended and why, and it is marked in their list of workspaces. Its portal, help centre and ticket links, on its custom domain too, only say they are temporarily unavailable, without its branding', es: 'Sus miembros ven una pantalla que dice que el workspace está suspendido y por qué, y aparece marcado en su lista de workspaces. Su portal, su centro de ayuda y sus enlaces de tickets, también en su dominio propio, solo dicen que no están disponibles temporalmente, sin su marca' },
          { en: 'A person can be suspended too, from their page in Administration → Users: they are signed out everywhere, and the workspaces their account owns are suspended with them and come back when they are reactivated', es: 'También se puede suspender a una persona, desde su página en Administración → Usuarios: se cierran todas sus sesiones, y los workspaces que posee su cuenta se suspenden con ella y vuelven al reactivarla' },
          { en: 'In Settings → Safety, choose what happens to the mail that reached a suspended workspace\x27s mailboxes once it is reactivated: tickets and replies without emails to the customers, as usual, or leave that mail out', es: 'En Ajustes → Seguridad eliges qué pasa con el correo que llegó a los buzones de un workspace suspendido cuando se reactiva: tickets y respuestas sin correos a los clientes, como siempre, o descartar ese correo' },
          { en: 'Installation administrators are alerted when a workspace opens more tickets or emails more customers in an hour than the limits set in Settings → Safety, with lower limits for workspaces created in the last week. The notice arrives in the app, by email and on Matrix, at most once a day per workspace and reason, and links to the workspaces so one can be suspended', es: 'Los administradores de la instalación reciben un aviso cuando un workspace abre más tickets o envía más correos a clientes en una hora de lo que permiten los límites de Ajustes → Seguridad, con límites más bajos para los workspaces creados en la última semana. El aviso llega en la app, por correo y por Matrix, como mucho una vez al día por workspace y motivo, y enlaza a los workspaces para poder suspenderlo' },
          { en: 'Installation administrators find everything deleted in any workspace in Administration → Deleted items: tickets, projects, departments, organizations and workspaces, with who deleted each and when. A deleted ticket can be read whole, with its conversation, and anything there can be restored as it was', 'en-GB': 'Installation administrators find everything deleted in any workspace in Administration → Deleted items: tickets, projects, departments, organisations and workspaces, with who deleted each and when. A deleted ticket can be read whole, with its conversation, and anything there can be restored as it was', es: 'Los administradores de la instalación encuentran todo lo eliminado en cualquier workspace en Administración → Elementos eliminados: tickets, proyectos, departamentos, organizaciones y workspaces, con quién eliminó cada cosa y cuándo. Un ticket eliminado se puede leer entero, con su conversación, y cualquier elemento se puede restaurar tal como estaba' },
          { en: 'Deleted items are kept until restored, as before. To erase them for good after a number of days, with their files, choose how long to keep them in Settings → Deleted items', es: 'Lo eliminado se conserva hasta que se restaura, como hasta ahora. Para borrarlo definitivamente pasado un número de días, con sus archivos, elige cuánto tiempo conservarlo en Ajustes → Elementos eliminados' },
        ],
      },
    ],
  },
  {
    version: '1.41.0',
    date: '2026-12-02',
    categories: [
      {
        title: { en: 'Email templates', es: 'Plantillas de correo' },
        features: [
          { en: 'Write the emails your customers receive in your own words, in Settings → Email templates: the ticket confirmation, the text before and after a team reply, the status change, the reopening and the satisfaction survey. Each one has a subject, a headline and a text with bold, italics, lists, links and subheadings', es: 'Escribe con tus palabras los correos que reciben tus clientes, en Ajustes → Plantillas de correo: la confirmación de recibido, el texto antes y después de una respuesta del equipo, el cambio de estado, la reapertura y la encuesta de satisfacción. Cada uno tiene asunto, titular y un texto con negrita, cursiva, listas, enlaces y subtítulos' },
          { en: 'Variables fill in the customer\'s name, the ticket reference and title, the link to the ticket, its status and priority, the agent\'s name and more. One that does not exist, or means nothing in that email, is marked and the template cannot be saved until it is fixed. An empty one leaves no stray space or comma', es: 'Las variables rellenan el nombre del cliente, la referencia y el título del ticket, el enlace al ticket, su estado y prioridad, el nombre del agente y más. Una que no existe, o que no significa nada en ese correo, se marca y la plantilla no se puede guardar hasta corregirla. Una vacía no deja espacios ni comas sueltos' },
          { en: 'Each email is written once for each language, and a customer gets it in theirs; where it is not written in that language, they get it in one it is written in. The editor shows the real email as the customer will get it, on desktop or phone width, and can send you a test', es: 'Cada correo se escribe una vez por idioma, y cada cliente lo recibe en el suyo; si no está escrito en ese idioma, lo recibe en uno en que sí lo esté. El editor muestra el correo real tal como lo recibirá el cliente, en ancho de escritorio o de móvil, y puede enviarte una prueba' },
          { en: 'A footer with your phone, website and opening hours closes every email to customers', es: 'Un pie con tu teléfono, tu web y tu horario de atención cierra cada correo a los clientes' },
          { en: 'An address can word its emails its own way, for example when the law fixes what it must say: turn it on in the address\'s Triggers tab. Each email keeps the workspace template until you write the address\'s own', es: 'Una dirección puede usar sus propios textos, por ejemplo cuando la ley fija lo que debe decir: se activa en la pestaña Avisos de la dirección. Cada correo sigue con la plantilla del workspace hasta que escribas el de la dirección' },
          { en: 'Every change, reset and test is kept in the audit log, with the text before and after', es: 'Cada cambio, restablecimiento y prueba queda en el registro de auditoría, con el texto de antes y de después' },
          { en: 'A workspace export carries its email templates and footer, and importing one can replace those of the workspace it goes into', es: 'La exportación de un workspace lleva sus plantillas de correo y su pie, y al importarla se pueden reemplazar las del workspace de destino' },
        ],
      },
      {
        title: { en: 'Ticket statuses', es: 'Estados de ticket' },
        features: [
          { en: 'Each workspace has its own ticket statuses, in Settings → Ticket statuses: add as many as you need (Pending approval, User testing, Awaiting deployment…), and rename, recolor, reorder or deactivate the built-in ones', es: 'Cada workspace tiene sus propios estados de ticket, en Ajustes → Estados de ticket: añade los que necesites (Pendiente de aprobación, En pruebas, Esperando despliegue…), y renombra, cambia de color, ordena o desactiva los de serie' },
          { en: 'The built-in statuses and categories are created in the workspace\'s language, and each person reads them in their own: in the app, in emails, in the portal and in Matrix. The ones you create or rename read the same in every language, and the settings show which are translated', es: 'Los estados y categorías de serie se crean en el idioma del workspace, y cada persona los ve en el suyo: en la aplicación, en los correos, en el portal y en Matrix. Los que creas o renombras se ven igual en todos los idiomas, y los ajustes muestran cuáles están traducidos' },
          { en: 'The workspace language moved from Settings → Email to Settings → General', es: 'El idioma del workspace pasa de Ajustes → Correo a Ajustes → General' },
          { en: 'Reports and My stats count tickets by status with each of your statuses, in its own name and colour', es: 'Reportes y Mis estadísticas cuentan los tickets por estado con cada uno de tus estados, con su nombre y su color' },
          { en: 'When you deactivate or delete a status that has tickets, you choose another one that does the same to move them to, or, when deactivating, let them keep it. Each ticket moved shows it in its activity, and the audit log keeps who did it', es: 'Al desactivar o eliminar un estado con tickets eliges otro que haga lo mismo para moverlos, o, al desactivarlo, que lo conserven. Cada ticket movido lo muestra en su actividad, y el registro de auditoría guarda quién lo hizo' },
          { en: 'A status says what happens to its tickets, chosen when it is created: in the queue, assigned, being worked on, waiting on the customer or a third party, done or discarded. Assignment, reopening, the satisfaction survey and reports follow it', es: 'Cada estado dice qué les pasa a sus tickets, y se elige al crearlo: en la cola, asignado, en curso, esperando al cliente o a un tercero, terminado o descartado. La asignación, la reapertura, la encuesta de satisfacción y los informes lo siguen' },
          { en: 'Waiting on the customer stops the SLA clock: the deadlines move by the time spent waiting. When the customer answers, from the portal or by email, the ticket goes back to work with the same agent', es: 'Esperando al cliente para el reloj del SLA: los plazos se corren lo que se estuvo esperando. Cuando el cliente responde, desde el portal o por correo, el ticket vuelve a trabajo con el mismo agente' },
          { en: 'Send as: the arrow next to Send replies and moves the ticket to any status in one go, replacing Send & Resolve. If the status cannot be set, nothing is sent', es: 'Enviar como: la flecha junto a Enviar responde y lleva el ticket a cualquier estado de una vez, en lugar de Enviar y Resolver. Si el estado no se puede poner, no se envía nada' },
          { en: 'The board has a column for each status, and the list, its filters, the ticket, the customer portal, emails and Matrix notices show the status by its name', es: 'El tablero tiene una columna por estado, y la lista, sus filtros, el ticket, el portal de clientes, los correos y los avisos de Matrix muestran el estado por su nombre' },
          { en: 'Pending is now called Assigned, which is what it means: somebody has the ticket but has not started on it', es: 'Pendiente pasa a llamarse Asignado, que es lo que significa: alguien tiene el ticket pero aún no ha empezado' },
          { en: 'Only the team\'s replies count as the first response, and a reply by email counts as much as one in the app', es: 'Solo las respuestas del equipo cuentan como primera respuesta, y una respuesta por correo cuenta igual que una desde la aplicación' },
          { en: 'The public API lists the statuses (GET /ticket-statuses), says each ticket\'s status and its name, and moves tickets to a status, also when commenting. The status change and reopen webhooks say which statuses the ticket moved between', es: 'La API pública lista los estados (GET /ticket-statuses), dice el estado de cada ticket y su nombre, y lleva tickets a un estado, también al comentar. Los webhooks de cambio de estado y de reapertura dicen entre qué estados se movió el ticket' },
        ],
      },
      {
        title: { en: 'Security', es: 'Seguridad' },
        features: [
          { en: 'The IMAP passwords of mailboxes, the SMTP passwords of the workspace sender and of the installation\'s email, and webhook secrets are now saved encrypted. Those saved before are encrypted when the server starts. If the encryption key changes, the settings say which password has to be typed again instead of failing quietly', es: 'Las contraseñas IMAP de los buzones, las contraseñas SMTP del remitente del workspace y del correo de la instalación, y los secretos de los webhooks se guardan ahora cifrados. Las guardadas antes se cifran al arrancar el servidor. Si cambia la clave de cifrado, los ajustes dicen qué contraseña hay que volver a escribir en lugar de fallar sin avisar' },
          { en: 'A workspace exported with its credentials still carries them readable, and importing it saves them encrypted', es: 'Un workspace exportado con sus credenciales las sigue llevando legibles, y al importarlo se guardan cifradas' },
        ],
      },
      {
        title: { en: 'Matrix', es: 'Matrix' },
        features: [
          { en: 'Typing the bot\'s Matrix ID fills in its server address, found the way Matrix apps find it or, failing that, from the domain\'s server .well-known, and says where it came from. Typing the domain instead of the server also works', es: 'Al escribir el ID de Matrix del bot se rellena la dirección de su servidor, buscada como la buscan las apps de Matrix o, si no, en el .well-known de servidor del dominio, y se dice de dónde salió. También funciona si se escribe el dominio en lugar del servidor' },
          { en: 'When the bot cannot connect, the message says why: the address redirects elsewhere, the name does not exist, the connection was refused, it did not answer in time or its certificate is not valid', es: 'Cuando el bot no puede conectarse, el mensaje dice por qué: la dirección redirige a otro sitio, el nombre no existe, se rechazó la conexión, no respondió a tiempo o su certificado no es válido' },
        ],
      },
      {
        title: { en: 'Notifications', es: 'Notificaciones' },
        features: [
          { en: 'System admins can get the new version notice on Matrix too, from the installation\'s bot. Administration → Updates has a Matrix switch next to email and in-app, and while the installation has no bot the switch stays off and says why', es: 'Los admins del sistema pueden recibir también por Matrix el aviso de versión nueva, desde el bot de la instalación. Administración → Actualizaciones tiene un interruptor de Matrix junto al correo y la app, y mientras la instalación no tenga bot el interruptor queda apagado y dice por qué' },
          { en: 'The new version notice joins the Team and account group in Settings → Notifications, and its email opens the Updates page with what is new', es: 'El aviso de versión nueva pasa al grupo Equipo y cuenta de Ajustes → Notificaciones, y su correo abre la página de Actualizaciones con las novedades' },
          { en: 'The notifications page uses the whole width and groups them by day (today, yesterday, then the date), in your time zone; the bell too', es: 'La página de notificaciones usa todo el ancho y las agrupa por día (hoy, ayer y luego la fecha), en tu zona horaria; la campana también' },
          { en: 'Older notifications load with Load more, beyond the latest 50', es: 'Las notificaciones más antiguas se cargan con Cargar más, después de las 50 últimas' },
          { en: 'Mark a notification as read, or as unread again, without opening it, on the page and in the bell', es: 'Marca una notificación como leída, o de nuevo como no leída, sin abrirla, en la página y en la campana' },
          { en: 'On a workspace\'s custom domain, the bell and the notifications page show only that helpdesk\'s notifications; the main address shows them all', es: 'En el dominio propio de un workspace, la campana y la página de notificaciones muestran solo las de ese helpdesk; la dirección principal las muestra todas' },
        ],
      },
      {
        title: { en: 'Branding', es: 'Marca' },
        features: [
          { en: 'A workspace\'s or the installation\'s own icon now fully replaces Open Helpdesk\'s in the browser tab and on the home screen of an iPhone or iPad, whatever its format', es: 'El icono propio de un workspace o de la instalación sustituye ahora por completo al de Open Helpdesk en la pestaña del navegador y en la pantalla de inicio del iPhone o el iPad, sea cual sea su formato' },
          { en: 'Sharper Open Helpdesk icon in every browser, and an app icon for installing it on a phone or computer', es: 'Icono de Open Helpdesk más nítido en todos los navegadores, y un icono de aplicación para instalarlo en el móvil o el ordenador' },
          { en: 'Installed from a workspace\'s custom domain, or from an installation with its own branding, the app takes that name and icon', es: 'Instalada desde el dominio propio de un workspace, o desde una instalación con marca propia, la aplicación lleva ese nombre y ese icono' },
          { en: 'The installation\x27s branding moved into System settings, as its Branding section', es: 'La marca de la instalación pasa a Ajustes del sistema, como su sección Marca' },
        ],
      },
      {
        title: { en: 'Languages', es: 'Idiomas' },
        features: [
          { en: 'English (British) joins the languages in Preferences, and the English there until now is called English (American). The portal follows a visitor\'s browser, so British English browsers read British English', es: 'El inglés británico se suma a los idiomas de Preferencias, y el inglés que había hasta ahora se llama inglés americano. El portal sigue el navegador de quien lo visita, así que un navegador en inglés británico lo lee en inglés británico' },
          { en: 'Emails, Matrix notices and the changelog follow British English too, with dates written the British way, and a workspace can choose it as the language of its invitations and Matrix rooms', es: 'Los emails, los avisos de Matrix y el registro de cambios también siguen el inglés británico, con las fechas a la británica, y un workspace puede elegirlo como idioma de sus invitaciones y sus salas de Matrix' },
          { en: 'The sign-in page starts in the browser\'s language, like the customer portal, and the language menu of both and of the API docs offers all three languages', es: 'La página de inicio de sesión empieza en el idioma del navegador, como el portal de clientes, y el menú de idioma de ambos y de la documentación de la API ofrece los tres idiomas' },
          { en: 'Each workspace has a default language, picked when creating it and changed in Settings → Default language. Its portal, its sign-in page on its own domain, its invitations and the people who join or write in for the first time start in it, whatever their browser says', es: 'Cada workspace tiene un idioma por defecto, que se elige al crearlo y se cambia en Ajustes → Idioma por defecto. Su portal, su página de inicio de sesión en su dominio propio, sus invitaciones y quien se une o escribe por primera vez empiezan en ese idioma, diga lo que diga su navegador' },
          { en: 'Apply to all members gives the default language to everyone in the workspace at once, customers included, except those who changed their own in Preferences', es: 'Aplicar a todos los miembros da el idioma por defecto a todos los del workspace de una vez, clientes incluidos, salvo quien cambió el suyo en Preferencias' },
          { en: 'The installation has a default language too, in System settings → Default language: the sign-in page on its own address and new users start in it when their workspace has not picked one, whatever their browser says', es: 'La instalación también tiene un idioma por defecto, en Ajustes del sistema → Idioma por defecto: la página de inicio de sesión en su dirección propia y los usuarios nuevos empiezan en él cuando su workspace no ha elegido uno, diga lo que diga su navegador' },
        ],
      },
      {
        title: { en: 'Design', es: 'Diseño' },
        features: [
          { en: 'Pages use the whole width of the screen. Forms and long texts keep a comfortable reading width, and small labels and secondary texts are larger and darker', es: 'Las páginas usan todo el ancho de la pantalla. Los formularios y los textos largos mantienen un ancho cómodo de lectura, y las etiquetas pequeñas y los textos secundarios son más grandes y oscuros' },
          { en: 'A ticket shows its properties beside the title, with its tags among them, and a larger title. Comments show who wrote them with the date below. Editing keeps the reference in place and changes the name where it is, and files can be added while editing', es: 'Un ticket muestra sus propiedades junto al título, con sus etiquetas entre ellas, y un título más grande. Los comentarios muestran quién los escribió con la fecha debajo. Al editar, la referencia se queda en su sitio y el nombre se cambia donde está, y se pueden añadir archivos mientras se edita' },
          { en: 'The comment box stays at the bottom of the screen while you read a ticket: click it to write, or expand it to write in full screen', es: 'La caja de comentarios se queda abajo en la pantalla mientras lees un ticket: haz clic para escribir, o amplíala para escribir a pantalla completa' },
          { en: 'My account: your profile, security, preferences, notifications and deleted workspaces are under one entry of the menu, with a menu of their own. Your profile lists your workspaces and your role in each', es: 'Mi cuenta: tu perfil, seguridad, preferencias, notificaciones y workspaces eliminados están bajo una sola entrada del menú, con un menú propio. Tu perfil muestra tus workspaces y tu rol en cada uno' },
          { en: 'Notifications are one table, a row per notice and a column per channel, and the first row turns a whole channel on or off. Without a Matrix bot, it says what is missing with one link to set it up', es: 'Las notificaciones son una sola tabla, una fila por aviso y una columna por canal, y la primera fila enciende o apaga un canal entero. Sin bot de Matrix, dice qué falta con un solo enlace para configurarlo' },
          { en: 'Administration: the list of workspaces shows each one\'s logo, members, tickets, custom domain and creation date, and Updates shows what is new beside the installed versions. Deleted workspaces is a list like the others', es: 'Administración: la lista de workspaces muestra el logo, los miembros, los tickets, el dominio propio y la fecha de alta de cada uno, y Actualizaciones muestra las novedades junto a las versiones instaladas. Workspaces eliminados es una lista como las demás' },
          { en: 'On a custom domain of a single workspace without its own branding, the top of the menu shows the workspace\'s name', es: 'En el dominio propio de un solo workspace sin marca propia, arriba del menú aparece el nombre del workspace' },
          { en: 'The settings search finds every setting in any of the app\x27s languages, and choosing one takes you straight to it on the page. A setting\x27s address can be shared to open it there', es: 'El buscador de ajustes encuentra todos los ajustes en cualquiera de los idiomas de la aplicación, y al elegir uno te lleva directo a él en la página. La dirección de un ajuste se puede compartir para abrirlo ahí' },
          { en: 'Tickets open on their own page, using the whole screen. Whoever prefers it opens them in a panel over the list instead, in My account → Tickets, and each workspace (Settings → Ticket view) and the installation (System settings → Tickets) choose for everyone who has not. The panel has a button to open the ticket on its page, and Ctrl or the middle button opens a ticket of the list in a new tab', es: 'Los tickets se abren en su propia página, usando toda la pantalla. Quien lo prefiera los abre en un panel sobre la lista, en Mi cuenta → Tickets, y cada workspace (Ajustes → Vista del ticket) y la instalación (Ajustes del sistema → Tickets) eligen por quien no lo haya hecho. El panel tiene un botón para abrir el ticket en su página, y Ctrl o el botón central abren un ticket de la lista en otra pestaña' },
          { en: 'My account has a search like the settings, which takes you straight to what you look for, and the menu under your name lists all its pages, Tickets included', es: 'Mi cuenta tiene un buscador como el de los ajustes, que te lleva directo a lo que buscas, y el menú bajo tu nombre muestra todas sus páginas, Tickets incluida' },
          { en: 'A resolved or discarded ticket is closed until it is reopened: the team, the API and the portal no longer write on it, and the ticket offers to reopen it instead', es: 'Un ticket resuelto o descartado queda cerrado hasta que se reabre: el equipo, la API y el portal ya no escriben en él, y el ticket ofrece reabrirlo en su lugar' },
          { en: 'The customer answering a resolved ticket by email reopens it within the workspace\x27s window, 14 days unless it chooses otherwise in Settings → Closed tickets, the same as reopening it from the portal. After that, or on a discarded ticket, their email opens a new ticket, a follow-up linked to the closed one. Out-of-office replies and bounces never reopen anything', es: 'Si el cliente responde por correo a un ticket resuelto, lo reabre dentro del plazo del workspace, 14 días salvo que elija otro en Ajustes → Tickets cerrados, igual que al reabrirlo desde el portal. Pasado el plazo, o en un ticket descartado, su correo abre un ticket nuevo de seguimiento, enlazado al cerrado. Las respuestas de fuera de oficina y los rebotes nunca reabren nada' },
        ],
      },
      {
        title: { en: 'Profiles & Avatars', es: 'Perfiles y Avatares' },
        features: [
          { en: 'If you link your Matrix account and have no avatar yet, its picture becomes your avatar. An avatar you already have is never replaced', es: 'Si vinculas tu cuenta de Matrix y aún no tienes avatar, su foto pasa a ser tu avatar. Un avatar que ya tengas nunca se sustituye' },
          { en: 'Import your avatar from Matrix or Gravatar whenever you like, from My account → Profile. Gravatar is only contacted when you click it, as it looks you up by your email address', es: 'Importa tu avatar de Matrix o Gravatar cuando quieras, desde Mi cuenta → Perfil. A Gravatar solo se le pregunta cuando haces clic, ya que te busca por tu dirección de correo' },
          { en: 'An imported picture is saved as your own photo, so you can change or remove it like one you uploaded, and nobody else\'s browser ever contacts Matrix or Gravatar to show it', es: 'Una foto importada se guarda como tu propia foto, así que puedes cambiarla o quitarla como una que hayas subido, y el navegador de nadie más contacta con Matrix ni Gravatar para mostrarla' },
          { en: 'Choose how people without a photo are shown: a grey figure, their initials or generated blobs, with a headset for the team. The installation picks one in System settings → Branding, and each workspace keeps it or picks its own in Settings → Brand and colors', 'en-GB': 'Choose how people without a photo are shown: a grey figure, their initials or generated blobs, with a headset for the team. The installation picks one in System settings → Branding, and each workspace keeps it or picks its own in Settings → Brand and colours', es: 'Elige cómo se ve a quien no tiene foto: una figura gris, sus iniciales o blobs generados, con cascos para el equipo. La instalación elige uno en Ajustes del sistema → Marca, y cada workspace lo mantiene o elige el suyo en Ajustes → Marca y colores' },
        ],
      },
      {
        title: { en: 'Organizations', 'en-GB': 'Organisations', es: 'Organizaciones' },
        features: [
          { en: 'Organizations can have a short reference, like AVM, set when creating or editing them and shown in the list. It is unique in the workspace', 'en-GB': 'Organisations can have a short reference, like AVM, set when creating or editing them and shown in the list. It is unique in the workspace', es: 'Las organizaciones pueden tener una referencia corta, como AVM, que se pone al crearlas o editarlas y se ve en la lista. Es única en el workspace' },
          { en: 'The public API lists organizations and reads one, finding them by reference, name or email domain, and lists the tickets of an organization by its reference. Tickets created through the API get the organization of the reporter\'s email domain, as in the web app, the portal and email. New API keys get the Read organizations permission; a key created before does not have it, so create a new one to use them', 'en-GB': 'The public API lists organisations and reads one, finding them by reference, name or email domain, and lists the tickets of an organisation by its reference. Tickets created through the API get the organisation of the reporter\'s email domain, as in the web app, the portal and email. New API keys get the Read organisations permission; a key created before does not have it, so create a new one to use them', es: 'La API pública lista las organizaciones y lee una, buscándolas por referencia, nombre o dominio de email, y lista los tickets de una organización por su referencia. Los tickets creados por la API reciben la organización del dominio de email de quien los reporta, como en la app web, el portal y el email. Las claves API nuevas tienen el permiso Leer organizaciones; una clave creada antes no lo tiene, así que crea una nueva para usarlas' },
          { en: 'Ticket references can carry the organization\'s reference, like TK-AVM-000042: turn it on in Settings → Ticket references. Tickets without an organization, or whose organization has no reference, keep the usual form, and every ticket keeps the reference it was created with. Email replies whose subject carries the reference of a ticket keep finding it, in the usual form or with the organization', 'en-GB': 'Ticket references can carry the organisation\'s reference, like TK-AVM-000042: turn it on in Settings → Ticket references. Tickets without an organisation, or whose organisation has no reference, keep the usual form, and every ticket keeps the reference it was created with. Email replies whose subject carries the reference of a ticket keep finding it, in the usual form or with the organisation', es: 'Las referencias de ticket pueden llevar la referencia de la organización, como TK-AVM-000042: se activa en Ajustes → Referencias de ticket. Los tickets sin organización, o cuya organización no tiene referencia, mantienen la forma habitual, y cada ticket conserva la referencia con la que se creó. Las respuestas por email cuyo asunto lleva la referencia de un ticket lo siguen encontrando, en la forma habitual o con la organización' },
          { en: 'The list of organizations shows each one\'s open and total tickets, and its columns can be dragged into another order and sorted by clicking their header', 'en-GB': 'The list of organisations shows each one\'s open and total tickets, and its columns can be dragged into another order and sorted by clicking their header', es: 'La lista de organizaciones muestra los tickets abiertos y en total de cada una, y sus columnas se pueden reordenar arrastrándolas y ordenar pulsando su cabecera' },
          { en: 'When ticket references carry the organization, Settings → Ticket references and the list of organizations point out the organizations that still have no reference', 'en-GB': 'When ticket references carry the organisation, Settings → Ticket references and the list of organisations point out the organisations that still have no reference', es: 'Cuando las referencias de ticket llevan la organización, Ajustes → Referencias de ticket y la lista de organizaciones señalan las organizaciones que aún no tienen referencia' },
          { en: 'A change to the reference format can be saved and given to the existing tickets in one step, with Save and convert', es: 'Un cambio en el formato de las referencias se puede guardar y aplicar a los tickets existentes en un solo paso, con Guardar y convertir' },
        ],
      },
      {
        title: { en: 'Email rules', es: 'Reglas de email' },
        features: [
          { en: 'A condition can hold several values and matches any of them, so a list of senders fits in one line, and the values are added, pasted as a list and corrected in their own window; conditions join with "or" as well as "and", and a rule can have other sets of conditions that also make it match. Under the conditions, a line says in plain words when the rule matches', es: 'Una condición admite varios valores y encaja con cualquiera de ellos, así que una lista de remitentes cabe en una línea, y los valores se añaden, se pegan como lista y se corrigen en su propia ventana; las condiciones se unen con "o" además de con "y", y una regla puede tener otros conjuntos de condiciones que también la hacen encajar. Bajo las condiciones, una línea dice en palabras cuándo encaja la regla' },
          { en: 'Every rule that matches applies its actions, from top to bottom, a later one overwriting what an earlier one set; "Stop here" keeps the rules below from running. Existing rules have Stop here on, so they work as before. The editor warns when an action overwrites one set by a rule above or earlier in the same rule', es: 'Cada regla que encaja aplica sus acciones, de arriba abajo, y una posterior sobrescribe lo que puso una anterior; "Parar aquí" evita que se ejecuten las de debajo. Las reglas que ya existían tienen Parar aquí activado, así que funcionan como antes. El editor avisa cuando una acción sobrescribe otra de una regla de más arriba o de la misma regla' },
          { en: 'The organization, department, assignee and tags of an action are picked from searchable lists instead of typed, and the activity of a ticket created by email shows which rules shaped it', 'en-GB': 'The organisation, department, assignee and tags of an action are picked from searchable lists instead of typed, and the activity of a ticket created by email shows which rules shaped it', es: 'La organización, el departamento, el asignado y las etiquetas de una acción se eligen de listas con buscador en vez de escribirse, y la actividad de un ticket creado por email muestra qué reglas le dieron forma' },
          { en: 'New rule actions: set the status (a discarded one too, never resolved), the project or a custom field; add followers; tell team members or whole departments, in the app, by email or on Matrix as each one chose; and stop the emails to the customer, for that ticket only or for every ticket of that sender. A status that needs an assignee waits in the queue when the rule assigns nobody, and the admins are told', es: 'Acciones nuevas en las reglas: poner el estado (también uno descartado, nunca resuelto), el proyecto o un campo personalizado; añadir seguidores; avisar a miembros del equipo o a departamentos enteros, en la app, por correo o por Matrix según lo que eligió cada uno; y cortar los correos al cliente, solo en ese ticket o en todos los tickets de ese remitente. Un estado que necesita asignado espera en la cola si la regla no asigna a nadie, y se avisa a los admins' },
          { en: 'A contact can be set to receive no emails from the workspace, and the admins of the installation can do the same for anyone across all workspaces. Their tickets, replies and portal go on as usual; the reply box says a reply will not be emailed, and every email left out shows in the email log as not sent', es: 'Se puede dejar a un contacto sin correos del workspace, y los admins de la instalación pueden hacer lo mismo con cualquier persona en todos los workspaces. Sus tickets, respuestas y portal siguen igual; el cuadro de respuesta avisa de que no se enviará por correo, y cada correo que no sale aparece en el registro de correos como no enviado' },
          { en: 'The page says rules apply to the emails that arrive in your mailboxes, and the From condition is now From address, as it compares the sender\'s address', es: 'La página dice que las reglas se aplican a los correos que llegan a tus buzones, y la condición De pasa a llamarse Dirección del remitente, porque compara la dirección de quien envía' },
        ],
      },
      {
        title: { en: 'Self-hosting', es: 'Instalación Propia' },
        features: [
          { en: 'Docker installs run on PostgreSQL 19. An install on an older version moves its database once with upgrade-postgres.sh, which keeps a dump and the old data and checks every table before starting; until then the database does not start, so nothing ever runs on an empty one', es: 'Las instalaciones con Docker usan PostgreSQL 19. Una instalación en una versión anterior mueve su base una vez con upgrade-postgres.sh, que guarda un volcado y los datos viejos y comprueba cada tabla antes de arrancar; hasta entonces la base no arranca, así que nada funciona nunca sobre una base vacía' },
        ],
      },
      {
        title: { en: 'Mailboxes', es: 'Buzones' },
        features: [
          { en: 'Each mailbox can send the replies of its tickets from its own address: with its own email server, or with the server of the workspace when it allows that address. The confirmation, replies, status changes, reopenings, assignments and satisfaction surveys of a ticket go out from the mailbox it came in through; a failure is never sent from another address, and the mailbox shows it', es: 'Cada buzón puede enviar las respuestas de sus tickets desde su propia dirección: con su propio servidor de correo, o con el del workspace si permite esa dirección. La confirmación, las respuestas, los cambios de estado, las reaperturas, las asignaciones y las encuestas de satisfacción de un ticket salen desde el buzón por el que entró; si falla, nunca se envía desde otra dirección y el buzón lo muestra' },
          { en: 'Email settings now live under Channels → Email: each mailbox shows its inbound and its outbound side, and the workspace sender covers tickets opened in the portal, the dashboard or the API', es: 'Los ajustes de correo pasan a Canales → Correo: cada buzón muestra su entrada y su salida, y el remitente del workspace cubre los tickets abiertos en el portal, el panel o la API' },
          { en: 'Connecting a mailbox takes four clear steps, done in any order: Inbound (the mail account and which emails become tickets, with the rarely changed settings folded under Advanced), Outbound (who customers see as the sender and which server delivers it, or send nothing), Triggers (which events email the customer) and a review in plain words before saving. Each step says what it is for, and on saving each one shows how many things are missing. Editing opens on the review, and marks the parts changed but not saved yet', es: 'Conectar un buzón lleva cuatro pasos claros, en el orden que quieras: Entrada (la cuenta de correo y qué correos se convierten en tickets, con los ajustes que casi no se tocan plegados en Avanzado), Salida (a quién ven los clientes como remitente y qué servidor lo entrega, o no enviar nada), Avisos (qué eventos envían un correo al cliente) y un resumen en palabras sencillas antes de guardar. Cada paso dice para qué sirve y, al guardar, cada uno muestra cuántas cosas le faltan. Al editar se abre en el resumen, y se marcan las partes cambiadas sin guardar' },
          { en: 'A mailbox can save a copy of every email it sends in its Sent folder, so replies show in that mailbox in your email app. The folder is found by itself or chosen, it is on by default for new mailboxes unless their provider already keeps that copy (Gmail, Microsoft 365, Outlook, Yahoo, Zoho), and a copy that cannot be saved never stops the email: the mailbox says why', es: 'Un buzón puede guardar una copia de cada correo que envía en su carpeta Enviados, para que las respuestas se vean en ese buzón desde tu programa de correo. La carpeta se encuentra sola o se elige, viene activada en los buzones nuevos salvo que su proveedor ya guarde esa copia (Gmail, Microsoft 365, Outlook, Yahoo, Zoho), y una copia que no se puede guardar nunca frena el correo: el buzón dice por qué' },
          { en: 'A mailbox that sends nothing to customers needs no outbound connection: turning sending off folds it away, and a connection already saved, or typed in full, is kept for when emails are turned on again. Only that switch turns sending on and off: meanwhile Triggers shows, greyed out, the emails that will come back', es: 'Un buzón que no envía nada a los clientes no necesita conexión de salida: al apagar el envío se pliega, y la conexión ya guardada, o escrita completa, se conserva para cuando se vuelvan a activar los correos. Solo ese interruptor activa y apaga el envío: mientras tanto, Avisos muestra en gris los correos que volverán' },
          { en: 'A mailbox that sends through its own server is saved only after a passing "Test sending" with those details, as Inbound already asks for its connection; editing asks again only when the way it signs in changes. Every missing field of the outgoing server is marked next to it', es: 'Un buzón que envía con su propio servidor solo se guarda tras una "Prueba de envío" correcta con esos datos, como Entrada ya pide con su conexión; al editar se pide de nuevo solo si cambia cómo entra a enviar. Cada campo que le falta al servidor de salida se marca junto a él' },
          { en: 'Choose from when a mailbox reads emails: from now on, today, the last 7 or 30 days, a date and time of your choice, or everything in the folder. A mailbox can start paused, and when resumed it picks up from its last check before the pause, so nothing that arrived meanwhile is missed, or from the moment you choose. Pausing only stops reading: replies on its tickets still go out from its address', es: 'Elige desde cuándo lee correos un buzón: desde ahora, hoy, los últimos 7 o 30 días, una fecha y hora a tu elección, o todo lo que haya en la carpeta. Un buzón puede empezar en pausa, y al reanudarlo sigue desde su última revisión antes de la pausa, para que no se pierda nada de lo que llegó entretanto, o desde el momento que elijas. Pausar solo deja de leer: las respuestas de sus tickets siguen saliendo desde su dirección' },
          { en: 'New mailboxes are checked every 5 minutes by default, from 30 seconds to an hour, with a warning below 2 minutes', es: 'Los buzones nuevos se revisan cada 5 minutos por defecto, de 30 segundos a una hora, con un aviso por debajo de 2 minutos' },
          { en: 'Choose for each mailbox which emails customers receive: the confirmation, replies, status changes, reopenings and the satisfaction survey, or nothing at all. Each ticket keeps the choice it was created with, and the team can change it on the ticket. Every email not sent because of it is in the audit log', es: 'Elige en cada buzón qué correos reciben los clientes: la confirmación, las respuestas, los cambios de estado, las reaperturas y la encuesta de satisfacción, o nada en absoluto. Cada ticket conserva lo que tenía al crearse, y el equipo puede cambiarlo en el ticket. Cada correo que no se envía por ello queda en el registro de auditoría' },
          { en: 'When you change which emails a mailbox sends, you can also apply it to its open tickets in one go. Closed tickets keep what they had, and so do tickets an email rule or an agent set', es: 'Al cambiar qué correos envía un buzón, puedes aplicarlo también a sus tickets abiertos de una vez. Los tickets cerrados conservan lo que tenían, y también los que ajustó una regla de email o un agente' },
          { en: 'The satisfaction survey only goes to customers, never to someone of the team who opened the ticket', es: 'La encuesta de satisfacción solo se envía a clientes, nunca a alguien del equipo que abrió el ticket' },
          { en: 'Aliases can be wildcards: one * before the @ for any text, such as helpdesk-*@example.com, or *@example.com for the whole domain, so hundreds of addresses need no alias each. When two mailboxes read the same inbox, an exact address wins over a wildcard and a longer wildcard over a shorter one, and the form says so as you add it. Replies still go out from the mailbox\'s own address', es: 'Los alias pueden ser comodines: un * antes de la @ para cualquier texto, como helpdesk-*@example.com, o *@example.com para todo el dominio, así cientos de direcciones no necesitan un alias cada una. Si dos buzones leen la misma bandeja, una dirección exacta gana a un comodín y un comodín más largo a uno más corto, y el formulario lo avisa al añadirlo. Las respuestas siguen saliendo desde la dirección propia del buzón' },
          { en: 'The workspace sender can be one of your mailboxes, picked from a list, instead of typing its server again: it sends with that mailbox\'s settings as they are, so a new password there applies to both. A server of your own is still there for an external relay. Deleting that mailbox keeps the workspace sender working with a copy of its server', es: 'El remitente del workspace puede ser uno de tus buzones, elegido de una lista, en lugar de volver a escribir su servidor: envía con los ajustes de ese buzón tal como estén, así que una contraseña nueva allí vale para los dos. Sigue habiendo un servidor propio para un relay externo. Borrar ese buzón deja el remitente del workspace funcionando con una copia de su servidor' },
          { en: 'When the workspace sender is one of your mailboxes, a failure of what it sends shows on that mailbox, and the emails of tickets it sends are also saved in its Sent folder when the mailbox keeps copies', es: 'Cuando el remitente del workspace es uno de tus buzones, un fallo de lo que envía se ve en ese buzón, y los correos de tickets que envía también se guardan en su carpeta Enviados si el buzón guarda copias' },
          { en: 'Protection against email loops: an email the helpdesk sent that comes back to one of its own addresses is not taken (someone writing from that account still is); an automatic email (an auto-reply, a bounce, a mailing robot) still opens its ticket, but nothing is ever sent back to it, and its auto-replies to a ticket only reach the team; and every automatic email the helpdesk sends is marked as such, so other systems do not answer it', es: 'Protección contra bucles de correo: un correo que envió el propio helpdesk y vuelve a una de sus direcciones no se toma (quien escribe desde esa cuenta sí entra); un correo automático (una respuesta automática, un rebote, un robot de envíos) sigue abriendo su ticket, pero nunca se le contesta nada, y sus respuestas automáticas a un ticket solo llegan al equipo; y cada correo automático que envía el helpdesk va marcado como tal, para que otros sistemas no lo contesten' },
          { en: 'The workspace sender says everything it sends: the notifications to your team and the invitations, as well as the emails of tickets opened in the portal, the dashboard or the API', es: 'El remitente del workspace dice todo lo que envía: los avisos a tu equipo y las invitaciones, además de los correos de los tickets abiertos en el portal, el panel o la API' },
          { en: 'Coming back to the email settings shows at once what changed meanwhile in another tab or by someone else', es: 'Al volver a los ajustes de correo se ve al momento lo que cambió entretanto en otra pestaña o por otra persona' },
          { en: 'Mailboxes no longer accept every email delivered to them (catch-all): they take mail sent to their address or to its aliases. Mailboxes that used catch-all now take their own address and say so until their settings are saved. The platform mailbox and the platform address of each workspace are gone', es: 'Los buzones ya no aceptan todo el correo que les llega (catch-all): toman el enviado a su dirección o a sus alias. Los que usaban catch-all pasan a tomar su propia dirección y lo avisan hasta que se guardan sus ajustes. Desaparecen el buzón de plataforma y la dirección de plataforma de cada workspace' },
          { en: 'An email sent to an alias of a mailbox now becomes a ticket; it used to be turned away as sent to an unknown address', es: 'Un correo enviado a un alias de un buzón ahora se convierte en ticket; antes se rechazaba como enviado a una dirección desconocida' },
        ],
      },
      {
        title: { en: 'Emails', es: 'Correos' },
        features: [
          { en: 'New design for every email: the name of the workspace at the top instead of Open Helpdesk, the ticket reference always in view, the message first in replies, larger and clearer text and buttons, and a line at the bottom saying why you get it. They read well on phones, in dark mode and in Outlook, Gmail and Apple Mail', es: 'Nuevo diseño para todos los correos: el nombre del workspace arriba en lugar de Open Helpdesk, la referencia del ticket siempre a la vista, el mensaje primero en las respuestas, textos y botones más grandes y claros, y una línea al final que dice por qué lo recibes. Se leen bien en el móvil, en modo oscuro y en Outlook, Gmail y Apple Mail' },
        ],
      },
      {
        title: { en: 'People', es: 'Personas' },
        features: [
          { en: 'Each member, contact and user has a full page: a summary with who they are and what can be done to them, and tabs for access, profile, tickets, notifications and preferences. Open it from the name or Edit in Members, Contacts or Administration → Users, and Back returns where you came from', es: 'Cada miembro, contacto y usuario tiene una página completa: un resumen con quién es y lo que se le puede hacer, y pestañas de acceso, perfil, tickets, notificaciones y preferencias. Se abre desde el nombre o Editar en Miembros, Contactos o Administración → Usuarios, y Atrás vuelve de donde vienes' },
          { en: 'Workspace admins can change a person\'s sign-in email, preferences and notifications, send them a password reset link or sign them out everywhere, when that person belongs only to their workspace and is not an admin. System admins can always. A new sign-in email tells the old address and signs the person out', es: 'Los admins del workspace pueden cambiar el correo de acceso, las preferencias y las notificaciones de una persona, enviarle un enlace para restablecer la contraseña o cerrar todas sus sesiones, cuando esa persona solo pertenece a su workspace y no es admin. Los admins del sistema pueden siempre. Un correo de acceso nuevo avisa a la dirección anterior y cierra sus sesiones' },
          { en: 'Suspend in this workspace: the person keeps their role, organization and tickets, but cannot open the workspace and gets none of its emails until you let them back in. Their other workspaces are not touched', 'en-GB': 'Suspend in this workspace: the person keeps their role, organisation and tickets, but cannot open the workspace and gets none of its emails until you let them back in. Their other workspaces are not touched', es: 'Suspender en este workspace: la persona conserva su rol, su organización y sus tickets, pero no puede entrar en el workspace ni recibe sus correos hasta que le devuelvas el acceso. Sus otros workspaces no cambian' },
          { en: 'Choose which emails a contact gets, kind by kind (received, replies, status changes, reopened, satisfaction survey), or turn them all off. A mailbox or a ticket can still turn off more', es: 'Elige qué correos recibe un contacto, tipo por tipo (recibido, respuestas, cambios de estado, reapertura, encuesta de satisfacción), o apágalos todos. Un buzón o un ticket pueden apagar más todavía' },
          { en: 'A person\'s page lists their tickets (the ones a contact opened, the ones assigned to someone on the team) and keeps internal notes about them that only the team sees', es: 'La página de una persona lista sus tickets (los que abrió un contacto, los asignados a alguien del equipo) y guarda notas internas sobre ella que solo ve el equipo' },
        ],
      },
      {
        title: { en: 'Fixes', es: 'Correcciones' },
        features: [
          { en: 'The satisfaction survey no longer counts a rating nobody gave: the links in the email open a page where the customer confirms with a button, so mail filters that open every link to scan it cannot rate. The page is in the language of the customer', es: 'La encuesta de satisfacción ya no cuenta valoraciones que nadie dio: los enlaces del correo abren una página donde el cliente confirma con un botón, así que los filtros de correo que abren todos los enlaces para analizarlos no pueden votar. La página sale en el idioma del cliente' },
          { en: '"Keep me signed in" no longer signs you out when the server is restarting or out of reach, for example during an update: the app says it is reconnecting and carries on once the server answers', es: '"Mantener la sesión iniciada" ya no cierra la sesión cuando el servidor se está reiniciando o no responde, por ejemplo durante una actualización: la app avisa de que está reconectando y sigue cuando el servidor contesta' },
          { en: 'Opening the sign-in page while already signed in takes you to your dashboard instead of asking you to sign in again', es: 'Abrir la página de inicio de sesión con la sesión ya iniciada te lleva a tu panel en lugar de pedirte que inicies sesión otra vez' },
          { en: 'The browser no longer fills your own sign-in details into the mail server fields of a mailbox or of the workspace sender, which made a mailbox look changed as soon as it was opened', es: 'El navegador ya no rellena tus datos de inicio de sesión en los campos del servidor de correo de un buzón o del remitente del workspace, lo que hacía que un buzón pareciera cambiado nada más abrirlo' },
          { en: 'The audit log explains why an email failed in plain words, such as the server refusing the user or password, instead of the server\'s raw message', es: 'El registro de auditoría explica en palabras sencillas por qué falló un correo, por ejemplo que el servidor rechazó el usuario o la contraseña, en lugar del mensaje en bruto del servidor' },
          { en: 'An email rule with an action left without its value is no longer saved without it: the rule says which action is missing what', es: 'Una regla de email con una acción sin valor ya no se guarda sin ella: la regla dice qué acción está incompleta' },
          { en: 'The card of a team member or contact no longer cuts or wraps their email, and stays inside the screen on a phone', es: 'La tarjeta de un miembro del equipo o de un contacto ya no corta ni parte su correo, y en el móvil queda dentro de la pantalla' },
        ],
      },
    ],
  },
  {
    version: '1.40.0',
    date: '2026-11-21',
    categories: [
      {
        title: { en: 'Matrix', es: 'Matrix' },
        features: [
          { en: 'Workspace notices in a Matrix room: new tickets, customer replies, assignments, status changes and missed SLA targets. Each ticket gets one message and its later notices answer in its thread. The installation has a bot that a workspace can replace with a custom bot, and Disconnect ends the bot\'s session on the server', es: 'Avisos del workspace en una sala de Matrix: tickets nuevos, respuestas de clientes, asignaciones, cambios de estado y plazos de SLA incumplidos. Cada ticket tiene un mensaje y sus avisos siguientes responden en su hilo. La instalación tiene un bot que cada workspace puede sustituir por un bot personalizado, y Desconectar cierra la sesión del bot en el servidor' },
          { en: 'Status notices say where the ticket went from and to, and one action that also assigns the ticket is one notice. Comments by the team can be announced too', es: 'Los avisos de estado dicen de dónde a dónde pasó el ticket, y una acción que además lo asigna es un solo aviso. También se pueden anunciar los comentarios del equipo' },
          { en: 'Notices count the attachments, and with Include attachments the images and documents of new tickets and comments arrive in the ticket\'s thread', es: 'Los avisos cuentan los adjuntos y, con Incluir adjuntos, las imágenes y documentos de los tickets nuevos y de los comentarios llegan al hilo del ticket' },
          { en: 'Check room shows the room\'s real name and members before saving it, so a mistyped room shows at once', es: 'Comprobar sala muestra el nombre real de la sala y sus miembros antes de guardarla, para ver enseguida si la sala está mal escrita' },
          { en: 'Personal notices on Matrix: each team member connects their own Matrix account in Settings → Notifications with a code the bot sends them, and chooses which events reach them there, next to email and in-app. They arrive in a private chat with the bot, threaded per ticket, with the subject but never the ticket\'s text', es: 'Avisos personales en Matrix: cada miembro del equipo conecta su propia cuenta de Matrix en Ajustes → Notificaciones con un código que le manda el bot, y elige qué eventos le llegan por ahí, junto al correo y la app. Llegan a un chat privado con el bot, en un hilo por ticket, con el asunto pero nunca el texto del ticket' },
          { en: 'The settings list the bots that may write to you and for which workspaces. Leaving one bot\'s chat pauses only that bot, and Reconnect invites you to a new chat', es: 'Los ajustes muestran qué bots pueden escribirte y para qué workspaces. Salir del chat de un bot pausa solo ese bot, y Reconectar te invita a un chat nuevo' },
          { en: 'A room for each organization, project or department besides the whole workspace\'s, which can leave out the tickets another room already tells of', 'en-GB': 'A room for each organisation, project or department besides the whole workspace\'s, which can leave out the tickets another room already tells of', es: 'Una sala por organización, proyecto o departamento además de la del workspace entero, que puede dejar fuera los tickets que ya cuenta otra sala' },
          { en: 'The bot can create the room itself and invite the team as its admins, and can leave a room when its notices stop', es: 'El bot puede crear la sala él mismo e invitar al equipo como administradores, y puede salir de una sala cuando dejan sus avisos' },
          { en: 'When another account replaces the bot, the new one is brought into the rooms and private chats before the old session ends', es: 'Cuando otra cuenta sustituye al bot, la nueva entra en las salas y chats privados antes de que se cierre la sesión anterior' },
          { en: 'On a busy queue at most 20 notices a minute reach each room and each person; the rest are summed up in one line', es: 'Con mucha actividad llegan como mucho 20 avisos por minuto a cada sala y a cada persona; el resto se resume en una línea' },
          { en: 'Opening the settings shows whether the bot is still in each room without making it join, and a room only checked but not saved is left again. The bot\'s server has to be reached over https', es: 'Al abrir los ajustes se ve si el bot sigue en cada sala sin que entre en ninguna, y una sala solo comprobada y no guardada se abandona de nuevo. Al servidor del bot hay que llegar por https' },
          { en: 'The bot is connected right on the Matrix settings page, and the rooms and the events a room can hear of show even before there is a bot. With no bot yet, Settings → Notifications shows the Matrix channel locked, says what is missing and links to where one is connected', es: 'El bot se conecta en la misma página de ajustes de Matrix, y las salas y los eventos que puede avisar una sala se ven aunque todavía no haya bot. Sin bot, Ajustes → Notificaciones muestra el canal de Matrix bloqueado, dice qué falta y enlaza a donde se conecta' },
        ],
      },
      {
        title: { en: 'Comments', es: 'Comentarios' },
        features: [
          { en: 'Typing @ offers the ticket\'s people first: its assignee, requester, followers and whoever wrote in it. Typing a name adds the rest of the team after them. A customer can be mentioned only when they are on the ticket', es: 'Al escribir @ salen primero las personas del ticket: quien lo tiene asignado, quien lo pidió, los seguidores y quien ha escrito en él. Al escribir un nombre aparece después el resto del equipo. A un cliente solo se le puede mencionar si está en el ticket' },
          { en: 'New notice "Mentioned me", by email, in the app and on Matrix: a team member mentioned in a comment hears it even with comment notices off, and gets it instead of the comment notice, never both', es: 'Nuevo aviso "Me mencionaron", por correo, en la app y por Matrix: a quien mencionan en un comentario le llega aunque tenga apagados los avisos de comentarios, y en lugar del aviso del comentario, nunca los dos' },
        ],
      },
      {
        title: { en: 'Notifications', es: 'Notificaciones' },
        features: [
          { en: 'New notice "New team member" for workspace admins, by email, in the app and on Matrix: someone joined the team by invitation, was added or was imported (a whole import is one notice), and opening it marks who joined on the members page. Customers are left out', es: 'Nuevo aviso "Nuevo miembro" para los admins del workspace, por correo, en la app y por Matrix: alguien entró en el equipo por invitación, alta o importación (una importación entera es un solo aviso), y al abrirlo la página de miembros marca a quien entró. Los clientes no cuentan' },
          { en: 'Settings → Notifications has a Team and account group, with each of its notices on or off by channel', es: 'Ajustes → Notificaciones tiene el grupo Equipo y cuenta, con cada uno de sus avisos activable por canal' },
        ],
      },
      {
        title: { en: 'Interface', es: 'Interfaz' },
        features: [
          { en: 'Confirmation dialogs show Confirm and Cancel in the app\'s language', es: 'Los diálogos de confirmación muestran Confirmar y Cancelar en el idioma de la app' },
          { en: 'The bell shows two lines of each notification, so a long one still says what happened', es: 'La campana muestra dos líneas de cada notificación, así que una larga sigue diciendo qué pasó' },
          { en: 'The members page fits a phone: the email goes under the name', es: 'La página de miembros cabe en el móvil: el email va bajo el nombre' },
        ],
      },
      {
        title: { en: 'Security', es: 'Seguridad' },
        features: [
          { en: 'Accepting or rejecting an invitation needs the link it was sent with, and only the invited person can reject it', es: 'Aceptar o rechazar una invitación exige el enlace con el que se envió, y solo la persona invitada puede rechazarla' },
          { en: 'Self-hosted installations can keep webhooks and a workspace\'s own Matrix server off the private network with ALLOW_PRIVATE_NETWORK_URLS=false, now passed by the docker-compose file. Stored secrets such as a bot\'s token are encrypted, with SECRETS_ENCRYPTION_KEY or a key derived from JWT_SECRET', es: 'Las instalaciones propias pueden mantener los webhooks y el servidor de Matrix de un workspace fuera de la red privada con ALLOW_PRIVATE_NETWORK_URLS=false, que ahora pasa el docker-compose. Los secretos guardados, como el token de un bot, van cifrados, con SECRETS_ENCRYPTION_KEY o una clave derivada de JWT_SECRET' },
        ],
      },
    ],
  },
  {
    version: '1.39.0',
    date: '2026-10-31',
    categories: [
      {
        title: { en: 'Users', es: 'Usuarios' },
        features: [
          { en: 'People without a photo get their own generated avatar instead of initials, kept if they change their name. Inside a workspace the team wears a headset on it, so agents stand out from customers', es: 'Quien no tiene foto recibe un avatar generado propio en lugar de las iniciales, que se mantiene aunque cambie de nombre. Dentro de un workspace el del equipo lleva unos auriculares, para distinguir a los agentes de los clientes' },
          { en: 'Photos and avatars in the members, contacts and system users lists, and the profile card also opens when hovering a person\'s avatar in tickets', es: 'Fotos y avatares en las listas de miembros, contactos y usuarios del sistema, y la tarjeta de perfil también se abre al pasar sobre el avatar de una persona en los tickets' },
        ],
      },
      {
        title: { en: 'Audit log', es: 'Registro de auditoría' },
        features: [
          { en: 'Sent emails in the audit log now show what the mail server answered, with its queue id, plus the Message-ID and any recipient it refused, so an email can be traced in the server\'s logs', es: 'Los correos enviados del registro de auditoría muestran ahora lo que respondió el servidor de correo, con su id de cola, el Message-ID y los destinatarios que rechazó, para poder seguir el correo en los logs del servidor' },
        ],
      },
      {
        title: { en: 'Updates', es: 'Actualizaciones' },
        features: [
          { en: 'Administration → Updates shows what each new version brings, all the ones not seen yet if several came at once, marked in the sidebar until they are seen', es: 'Administración → Actualizaciones muestra lo que trae cada versión nueva, todas las que no se habían visto si llegaron varias a la vez, marcadas en el sidebar hasta que se ven' },
          { en: 'The new-version notice no longer arrives right after installing that version, the In the app switch is respected, and the notice settings sit in one row above the news', es: 'El aviso de versión nueva ya no llega justo después de instalar esa versión, se respeta el interruptor En la app y los ajustes del aviso están en una fila encima de las novedades' },
        ],
      },
    ],
  },
  {
    version: '1.38.0',
    date: '2026-10-27',
    categories: [
      {
        title: { en: 'Custom domains', es: 'Dominios propios' },
        features: [
          { en: 'Check now on a custom domain that stopped passing the daily check: it is trusted again at once if its DNS or its verification TXT record is found, without waiting for the next day', es: 'Comprobar ahora en un dominio propio que dejó de pasar la comprobación diaria: si se encuentra su DNS o su registro TXT de verificación, vuelve a ser de confianza al momento, sin esperar al día siguiente' },
          { en: 'When the installation cannot be reached while signing in on a custom domain, the page says so and asks to reload, instead of saying the address does not belong to it', es: 'Si al entrar en un dominio propio no se puede conectar con la instalación, la página lo dice y pide recargar, en vez de decir que la dirección no le pertenece' },
          { en: 'A custom domain that points to the installation passes the checks even when the server sees its own address differently from the rest of the world, as in some containers', es: 'Un dominio propio que apunta a la instalación pasa las comprobaciones aunque el servidor vea su propia dirección de otra forma que el resto del mundo, como pasa en algunos contenedores' },
          { en: 'Self-hosted: CUSTOM_DOMAIN_CNAME_TARGET also works if it is pasted with https://, a path or a port, a value that is not a host name is reported at startup, and without it the custom domain settings say the installation has none set', es: 'Instalación propia: CUSTOM_DOMAIN_CNAME_TARGET también funciona si se pega con https://, una ruta o un puerto, un valor que no es un nombre de host se avisa al arrancar y, sin él, los ajustes del dominio propio dicen que la instalación no lo tiene configurado' },
        ],
      },
      {
        title: { en: 'Users', es: 'Usuarios' },
        features: [
          { en: 'The system user list shows where each person came from (Reddit, Google, a link with ?ref= or utm tags, or direct), how their account was created and when, and can be sorted by it. Hover it to see the details', es: 'La lista de usuarios del sistema muestra de dónde llegó cada persona (Reddit, Google, un enlace con ?ref= o etiquetas utm, o directo), cómo se creó su cuenta y cuándo, y se puede ordenar por ello. Al pasar el ratón se ven los detalles' },
          { en: 'Where someone came from is recorded only for accounts created from now on; existing accounts show how they were created when it is known. Between visits it is only remembered if the visitor accepted the cookies of the banner', es: 'De dónde llegó alguien se guarda solo en las cuentas creadas a partir de ahora; las que ya existían muestran cómo se crearon cuando se sabe. Entre una visita y otra solo se recuerda si la persona aceptó las cookies del aviso' },
        ],
      },
    ],
  },
  {
    version: '1.37.2',
    date: '2026-10-22',
    categories: [
      {
        title: { en: 'Sign-in', es: 'Inicio de sesión' },
        features: [
          { en: 'Signing out and back in on a custom domain with Remember me keeps the session on the main address too', es: 'Al cerrar sesión y volver a entrar en un dominio propio con Recordarme, la dirección principal también conserva la sesión' },
          { en: 'A custom domain that can no longer receive the session stays on its own sign-in page instead of stopping on the main address', es: 'Un dominio propio que ya no puede recibir la sesión se queda en su propio inicio de sesión, en vez de pararse en la dirección principal' },
          { en: 'A custom domain behind a proxy such as Cloudflare stays trusted while it keeps its verification TXT record', es: 'Un dominio propio detrás de un proxy como Cloudflare sigue siendo de confianza mientras mantenga su registro TXT de verificación' },
        ],
      },
    ],
  },
  {
    version: '1.37.0',
    date: '2026-10-22',
    categories: [
      {
        title: { en: 'Tickets', es: 'Tickets' },
        features: [
          { en: 'Filter by several statuses at once (Open, Pending, In progress, Resolved, Discarded), or tick All', es: 'Filtra por varios estados a la vez (Abierto, Pendiente, En curso, Resuelto, Descartado), o marca Todos' },
          { en: 'Every filter takes several values: priorities, departments, organizations and categories, with "No department", "No organization" and "No category"', 'en-GB': 'Every filter takes several values: priorities, departments, organisations and categories, with "No department", "No organisation" and "No category"', es: 'Todos los filtros admiten varios valores: prioridades, departamentos, organizaciones y categorías, con "Sin departamento", "Sin organización" y "Sin categoría"' },
          { en: '"My departments" shows the tickets of the departments you are in', es: '"Mis departamentos" muestra los tickets de los departamentos en los que estás' },
          { en: 'The filters are remembered for each workspace in this browser, and the status chip always shows which tickets you see', es: 'Los filtros se recuerdan por workspace en este navegador, y el chip de estado siempre dice qué tickets ves' },
          { en: 'The board reloads when you change the project, organization or category', 'en-GB': 'The board reloads when you change the project, organisation or category', es: 'El tablero se recarga al cambiar de proyecto, organización o categoría' },
          { en: 'Reopen a resolved or discarded ticket giving the reason, and choose which column it goes back to and who handles it; whoever resolved it is told', es: 'Reabre un ticket resuelto o descartado indicando el motivo, y elige a qué columna vuelve y quién lo lleva; quien lo resolvió recibe un aviso' },
          { en: 'Status and assignee always go together: moving a ticket to Open sends it back to the queue, and moving an unassigned one to Pending or In progress assigns it to you. Changing the status tells you before you confirm', es: 'Estado y asignado van siempre de la mano: pasar un ticket a Abierto lo devuelve a la cola, y pasar uno sin asignar a Pendiente o En curso te lo asigna a ti. El cambio de estado te avisa antes de confirmar' },
        ],
      },
      {
        title: { en: 'Departments', es: 'Departamentos' },
        features: [
          { en: 'Pick the agents when you create or edit a department, several at once, and save them with the rest', es: 'Elige los agentes al crear o editar un departamento, varios a la vez, y se guardan con el resto' },
          { en: 'A department without agents says so and offers to add them; the list shows who is in each one', es: 'Un departamento sin agentes lo indica y ofrece añadirlos; la lista muestra quién está en cada uno' },
          { en: 'The agent picker explains why someone cannot be added and links to Members and Invitations', es: 'El selector de agentes explica por qué no se puede añadir a alguien y enlaza a Miembros e Invitaciones' },
        ],
      },
      {
        title: { en: 'Portal', es: 'Portal' },
        features: [
          { en: 'Requesters can reopen their ticket for 14 days after it is resolved', es: 'El solicitante puede reabrir su ticket durante los 14 días siguientes a su resolución' },
        ],
      },
      {
        title: { en: 'Reports', es: 'Informes' },
        features: [
          { en: 'Reopened tickets no longer count as resolved', es: 'Los tickets reabiertos ya no cuentan como resueltos' },
        ],
      },
      {
        title: { en: 'API', es: 'API' },
        features: [
          { en: 'The ticket list accepts several statuses or priorities separated by commas (status=open,pending)', es: 'La lista de tickets acepta varios estados o prioridades separados por comas (status=open,pending)' },
          { en: 'New POST /tickets/:id/reopen endpoint and ticket.reopened webhook', es: 'Nuevo endpoint POST /tickets/:id/reopen y webhook ticket.reopened' },
          { en: 'Changing a closed ticket to an active status returns 400', es: 'Cambiar el estado de un ticket cerrado a uno activo devuelve 400' },
          { en: 'In PATCH /tickets/:id, status and assigneeId sent together must fit, and the assignee is applied first', es: 'En PATCH /tickets/:id, status y assigneeId enviados juntos deben encajar, y el asignado se aplica primero' },
        ],
      },
      {
        title: { en: 'Lists', es: 'Listas' },
        features: [
          { en: 'The ticket list shows how many tickets there are and lets you go to any page; the page stays in the address', es: 'La lista de tickets dice cuántos hay y permite ir a cualquier página; la página queda en la dirección' },
          { en: 'Choose 20, 50 or 100 tickets per page; this browser remembers it', es: 'Elige 20, 50 o 100 tickets por página; este navegador lo recuerda' },
          { en: 'Changing the project, department, organization or category goes back to the first page, so tickets no longer seem to vanish', 'en-GB': 'Changing the project, department, organisation or category goes back to the first page, so tickets no longer seem to vanish', es: 'Cambiar de proyecto, departamento, organización o categoría vuelve a la primera página, así los tickets ya no parecen desaparecer' },
          { en: 'The audit logs and My stats use the same page controls', es: 'Los registros de auditoría y Mis estadísticas usan los mismos controles de página' },
          { en: 'Empty pages show their sidebar icon, say what the section is for and offer to create the first item; a filter that matches nothing offers to clear it', es: 'Las páginas vacías muestran su icono del menú, explican para qué sirve la sección y ofrecen crear el primer elemento; un filtro sin resultados ofrece limpiarlo' },
          { en: 'Only members who can manage projects see the buttons to create, edit and delete them', es: 'Solo quien puede gestionar proyectos ve los botones para crearlos, editarlos y borrarlos' },
        ],
      },
    ],
  },
  {
    version: '1.36.0',
    date: '2026-10-20',
    categories: [
      {
        title: { en: 'Settings', es: 'Ajustes' },
        features: [
          { en: 'Workspace settings have a menu on the left with a page for each section, and each section has its own address to share or bookmark', es: 'Los ajustes del espacio tienen un menú a la izquierda con una página por sección, y cada sección tiene su propia dirección para compartirla o guardarla' },
          { en: 'Search the settings by section or field, in English or Spanish; press / to start', es: 'Busca en los ajustes por sección o por campo, en inglés o en español; pulsa / para empezar' },
          { en: 'System settings use the same menu and search', es: 'Los ajustes del sistema usan el mismo menú y buscador' },
          { en: 'A new General section shows the workspace name, address and members, also to the owner', es: 'Nueva sección General con el nombre, la dirección y los miembros del espacio; también la ve el dueño' },
          { en: 'Leaving a section with unsaved changes asks before discarding them', es: 'Al salir de una sección con cambios sin guardar se pide confirmación antes de descartarlos' },
          { en: 'Removing the SLA policy can be undone for a few seconds', es: 'Quitar la política de SLA se puede deshacer durante unos segundos' },
          { en: 'Convert tickets is only available when some tickets use another reference format, and says how many', es: 'Convertir tickets solo se activa cuando hay tickets con la referencia en otro formato, e indica cuántos' },
          { en: 'On a phone, settings open as a list of sections', es: 'En el móvil, los ajustes se abren como una lista de secciones' },
        ],
      },
      {
        title: { en: 'Navigation', es: 'Navegación' },
        features: [
          { en: 'The sidebar folds into a strip of icons with a button or the [ key, and remembers your choice', es: 'La barra lateral se pliega en una tira de iconos con un botón o la tecla [, y recuerda tu elección' },
          { en: 'Every link in the sidebar and the user menu has an icon; when folded, names show on hover', es: 'Todos los enlaces de la barra lateral y del menú de usuario tienen icono; plegada, el nombre aparece al pasar el ratón' },
        ],
      },
    ],
  },
  {
    version: '1.35.1',
    date: '2026-10-19',
    categories: [
      {
        title: { en: 'Portal', es: 'Portal' },
        features: [
          { en: 'With the portal closed, someone already signed in goes straight to their workspace instead of the sign-in page, also on the custom domain', es: 'Con el portal cerrado, quien ya tiene sesión va directo a su workspace en vez de a la página de inicio de sesión, también en el dominio propio' },
          { en: 'With the portal closed, the custom domain\'s address opens the usual sign-in page', es: 'Con el portal cerrado, la dirección del dominio propio abre el inicio de sesión habitual' },
          { en: 'Changes to the portal and knowledge base settings apply at once, without reloading the page', es: 'Los cambios en los ajustes del portal y de la base de conocimiento se aplican al momento, sin recargar la página' },
        ],
      },
      {
        title: { en: 'Sign-in', es: 'Inicio de sesión' },
        features: [
          { en: 'A custom domain picks up the main address\'s session again even if that tab tried before without one', es: 'El dominio propio vuelve a recoger la sesión de la dirección principal aunque esa pestaña lo intentara antes sin ella' },
        ],
      },
      {
        title: { en: 'Email', es: 'Email' },
        features: [
          { en: 'Testing a saved custom email sender\'s connection uses its saved password, as the mailboxes and system email already did', es: 'Probar la conexión del remitente personalizado ya guardado usa su contraseña guardada, como ya hacían los buzones y el correo del sistema' },
          { en: 'Connection tests only use a saved password with its same server and user; for another one, type it', es: 'Las pruebas de conexión solo usan la contraseña guardada con su mismo servidor y usuario; para otro, hay que escribirla' },
          { en: 'When editing the sender, system email or a mailbox, the password field warns when a change of server or user means typing it again', es: 'Al editar el remitente, el correo del sistema o un buzón, el campo de contraseña avisa cuando un cambio de servidor o usuario obliga a escribirla de nuevo' },
          { en: 'Saving with another server or user requires typing the password', es: 'Guardar con otro servidor o usuario exige escribir la contraseña' },
        ],
      },
    ],
  },
  {
    version: '1.35.0',
    date: '2026-10-18',
    categories: [
      {
        title: { en: 'Portal', es: 'Portal' },
        features: [
          { en: 'Close the public portal from Settings: customers sign in to open and follow their tickets, on the custom domain and on the installation address', es: 'Cerrar el portal público desde Ajustes: los clientes inician sesión para crear y seguir sus tickets, en el dominio propio y en la dirección de la instalación' },
          { en: 'The knowledge base has its own switch: public while the portal is closed, or private', es: 'La base de conocimiento tiene su propio interruptor: pública con el portal cerrado, o privada' },
          { en: 'While the portal is closed, emails take customers to the dashboard, and those who only write by email are asked to reply to the email', es: 'Con el portal cerrado, los correos llevan a los clientes al panel, y a quien solo escribe por correo se le pide responder al correo' },
          { en: 'An old ticket link opened while the portal is closed asks to sign in and then opens the ticket', es: 'Un enlace de ticket antiguo abierto con el portal cerrado pide iniciar sesión y luego abre el ticket' },
        ],
      },
      {
        title: { en: 'Accessibility', es: 'Accesibilidad' },
        features: [
          { en: 'Switches are easier to see and press, and screen readers say what each one does', es: 'Los interruptores se ven y se pulsan mejor, y los lectores de pantalla dicen qué hace cada uno' },
          { en: 'Confirmation dialogs keep the keyboard inside and announce what they ask', es: 'Los diálogos de confirmación mantienen el teclado dentro y anuncian lo que preguntan' },
        ],
      },
      {
        title: { en: 'Updates', es: 'Actualizaciones' },
        features: [
          { en: 'After an update, a tab that was already open reloads into the new version instead of showing an error', es: 'Tras una actualización, una pestaña ya abierta se recarga a la versión nueva en vez de mostrar un error' },
        ],
      },
    ],
  },
  {
    version: '1.34.1',
    date: '2026-10-18',
    categories: [
      {
        title: { en: 'Updates', es: 'Actualizaciones' },
        features: [
          { en: 'The Updates page and the updater explain that the product version is made of the backend and client versions, each with its own number', es: 'La página de Actualizaciones y el actualizador explican que la versión del producto está formada por las del backend y el client, cada una con su propio número' },
          { en: 'Installing or updating no longer builds native code, so newer npm versions that block install scripts cannot break signing in', es: 'Instalar o actualizar ya no compila código nativo, así que las versiones nuevas de npm que bloquean los scripts de instalación no pueden romper el inicio de sesión' },
        ],
      },
    ],
  },
  {
    version: '1.34.0',
    date: '2026-10-17',
    categories: [
      {
        title: { en: 'Sign-in', es: 'Inicio de sesión' },
        features: [
          { en: 'Signed in with "Keep me signed in", workspaces on their own domain open without asking for the password again', es: 'Con "Mantener sesión iniciada", los espacios con dominio propio se abren sin volver a pedir la contraseña' },
          { en: 'Signing out ends the session at once on every address of the installation and in every open tab', es: 'Cerrar sesión la termina al momento en todas las direcciones de la instalación y en todas las pestañas abiertas' },
          { en: 'A deactivated user is signed out at once', es: 'Un usuario desactivado sale al momento de todas sus sesiones' },
          { en: 'Workspace admins get an email when their custom domain stops pointing to the installation', es: 'Los administradores de un espacio reciben un correo si su dominio propio deja de apuntar a la instalación' },
        ],
      },
      {
        title: { en: 'Workspaces', es: 'Espacios de trabajo' },
        features: [
          { en: 'A system admin viewing a workspace they are not a member of is told what they miss and can join as admin in one click, also from where they would expect to see themselves: assigning, adding a follower, mentioning and adding agents to a department', es: 'Un administrador del sistema que ve un espacio del que no es miembro recibe un aviso de lo que se pierde y puede unirse como admin con un clic, también desde donde esperaría verse: al asignar, al añadir un seguidor, al mencionar y al añadir agentes a un departamento' },
          { en: 'The workspace list shows "Not a member" for those workspaces instead of "Admin"', es: 'La lista de espacios muestra "No eres miembro" en esos espacios en lugar de "Admin"' },
        ],
      },
      {
        title: { en: 'Tickets', es: 'Tickets' },
        features: [
          { en: 'The ticket sidebar always shows the first response and resolution times, as "<1m" when it took less than a minute', es: 'La barra lateral del ticket siempre muestra los tiempos de primera respuesta y de resolución, como "<1m" si tardó menos de un minuto' },
          { en: 'Saving a ticket or comment without changing its text no longer marks it as edited', es: 'Guardar un ticket o un comentario sin cambiar su texto ya no lo marca como editado' },
          { en: 'Closing a ticket you are editing asks before discarding your changes, also with the X, a click outside or Escape', es: 'Cerrar un ticket que estás editando pregunta antes de descartar los cambios, también con la X, un clic fuera o Escape' },
        ],
      },
      {
        title: { en: 'Email', es: 'Email' },
        features: [
          { en: 'Emailed replies keep only what the customer wrote, in any language and from Gmail, Outlook, Thunderbird, Apple Mail and more', es: 'Las respuestas por email muestran solo lo que escribió el cliente, en cualquier idioma y desde Gmail, Outlook, Thunderbird, Apple Mail y otros' },
          { en: 'Nothing of an email is lost: the quoted message and the signature are folded under the comment, under "Show quoted text"', es: 'No se pierde nada del email: el mensaje citado y la firma quedan plegados bajo el comentario, en "Mostrar texto citado"' },
          { en: 'The email that opens a ticket is kept whole, forwards included', es: 'El email que abre un ticket se guarda entero, también si es un reenvío' },
          { en: 'Emails you can answer show a line to write the reply above', es: 'Los emails a los que se puede responder muestran una línea para escribir la respuesta encima' },
        ],
      },
      {
        title: { en: 'Account', es: 'Cuenta' },
        features: [
          { en: 'After verifying your email, Continue takes you to where you left the setup; a tab waiting for it moves on by itself', es: 'Tras verificar tu correo, Continuar te lleva a donde dejaste la configuración; una pestaña que lo esperaba avanza sola' },
          { en: 'Signing in with Google, or from another device, no longer skips setting up your first workspace', es: 'Entrar con Google, o desde otro dispositivo, ya no se salta la creación de tu primer espacio' },
          { en: 'Right after verifying your email, the next steps work without signing in again', es: 'Justo después de verificar tu correo, los pasos siguientes funcionan sin volver a iniciar sesión' },
        ],
      },
      {
        title: { en: 'Portal', es: 'Portal' },
        features: [
          { en: 'Every customer on a ticket gets their own portal link, so a colleague in copy who answers can follow the ticket and reply from the portal under their own name', es: 'Cada cliente de un ticket tiene su propio enlace al portal: un compañero en copia que responde puede seguir el ticket y contestar desde el portal con su nombre' },
          { en: 'Tickets opened on behalf of a customer, in the app or through the API, send them the confirmation with their portal link', es: 'Los tickets abiertos en nombre de un cliente, desde la app o la API, le envían la confirmación con su enlace al portal' },
          { en: 'A portal link stops working when its owner is removed as a follower, leaves the workspace or is deactivated', es: 'Un enlace al portal deja de funcionar cuando se quita a su dueño como seguidor, sale del espacio o se desactiva' },
          { en: 'In the portal, only the team\'s replies carry the Agent label', es: 'En el portal, solo las respuestas del equipo llevan la etiqueta Agente' },
        ],
      },
      {
        title: { en: 'API', es: 'API' },
        features: [
          { en: 'Open a ticket on behalf of a customer through the public API with onBehalfOf', es: 'Abre un ticket en nombre de un cliente desde la API pública con onBehalfOf' },
        ],
      },
    ],
  },
  {
    version: '1.33.0',
    date: '2026-10-14',
    categories: [
      {
        title: { en: 'Tickets', es: 'Tickets' },
        features: [
          { en: 'Attach files while commenting, with the clip, by dragging or by pasting, also from the portal; each file shows with its comment', es: 'Adjunta archivos al comentar, con el clip, arrastrando o pegando, también desde el portal; cada archivo se muestra con su comentario' },
          { en: 'The Activity tab tells the whole story of the ticket in one timeline, in a full or a summary view', es: 'La pestaña Actividad cuenta la historia completa del ticket en una sola línea de tiempo, en vista completa o resumida' },
          { en: 'Add and remove followers at any time, without entering edit mode, with a notice each time', es: 'Añade y quita seguidores en cualquier momento, sin entrar en edición, con un aviso cada vez' },
          { en: 'The story says why someone follows a ticket: they commented, were mentioned or were offered the ticket', es: 'La historia dice por qué alguien sigue un ticket: comentó, le mencionaron o le ofrecieron el ticket' },
          { en: 'Admins and supervisors can leave a ticket unassigned, and agents can unassign themselves; the ticket goes back to the open queue', es: 'Admins y supervisores pueden dejar un ticket sin asignar, y los agentes pueden desasignarse; el ticket vuelve a la cola de abiertos' },
          { en: 'The ticket sidebar shows when it was created, when and by whom it was resolved, and its last activity', es: 'La barra lateral del ticket muestra cuándo se creó, cuándo y quién lo resolvió, y su última actividad' },
          { en: 'SLA targets show under each time, with what is left or how late it is', es: 'Los objetivos SLA aparecen bajo cada tiempo, con lo que queda o cuánto se ha pasado' },
          { en: 'The new ticket form is laid out in two columns, like the ticket itself', es: 'El formulario de nuevo ticket se organiza en dos columnas, como el propio ticket' },
          { en: 'In the ticket list, a row with many tags stays on one line', es: 'En la lista de tickets, una fila con muchas etiquetas se mantiene en una línea' },
        ],
      },
      {
        title: { en: 'Email', es: 'Email' },
        features: [
          { en: 'A reply to any ticket email lands on its ticket, also when answering the confirmation, instead of opening a new one', es: 'La respuesta a cualquier email de un ticket llega a su ticket, también al contestar la confirmación, en vez de abrir uno nuevo' },
          { en: 'The quoted text of Gmail, Outlook and Thunderbird is left out of emailed replies', es: 'El texto citado de Gmail, Outlook y Thunderbird se quita de las respuestas por email' },
          { en: 'Every recipient gets their own email, so nobody sees the other addresses', es: 'Cada destinatario recibe su propio email, así nadie ve las otras direcciones' },
          { en: 'Comment emails bring the whole formatted comment and its files, and link customers to the portal and the team to the dashboard', es: 'Los emails de comentarios traen el comentario completo con formato y sus archivos, y llevan al cliente al portal y al equipo al panel' },
          { en: 'Commenting on a ticket makes you follow it, so the answer reaches you', es: 'Comentar en un ticket hace que lo sigas, para que te llegue la respuesta' },
          { en: 'When a customer answers a ticket nobody on the team owns or follows, admins and supervisors are told in the app and by email, with a preference to turn it off', es: 'Cuando un cliente responde a un ticket que nadie del equipo tiene asignado ni sigue, se avisa a admins y supervisores en la app y por email, con una preferencia para desactivarlo' },
          { en: 'Email settings suggest the mail server for the address\'s domain, follow it when the domain changes and say where it came from, also in the system settings', es: 'Los ajustes de email sugieren el servidor del dominio de la dirección, lo siguen cuando cambia el dominio y dicen de dónde sale, también en los ajustes del sistema' },
        ],
      },
      {
        title: { en: 'Portal', es: 'Portal' },
        features: [
          { en: 'The description and the replies show with their formatting', es: 'La descripción y las respuestas se muestran con su formato' },
          { en: 'Custom fields show by their name, with readable values', es: 'Los campos personalizados se muestran con su nombre y valores legibles' },
        ],
      },
      {
        title: { en: 'Stats', es: 'Estadísticas' },
        features: [
          { en: 'My stats lists your tickets, and a ticket opens in a window over the page, as from the ticket list', es: 'Mis estadísticas lista tus tickets, y un ticket se abre en una ventana sobre la página, como desde la lista de tickets' },
        ],
      },
    ],
  },
  {
    version: '1.32.1',
    date: '2026-10-11',
    categories: [
      {
        title: { en: 'Tickets', es: 'Tickets' },
        features: [
          { en: 'Tickets and replies that arrive by email keep their paragraphs and line breaks', es: 'Los tickets y respuestas que llegan por email conservan sus párrafos y saltos de línea' },
          { en: 'Saving a ticket or a comment without changing it no longer marks it as edited', es: 'Guardar un ticket o un comentario sin cambiarlo ya no lo marca como editado' },
        ],
      },
      {
        title: { en: 'Speed', es: 'Velocidad' },
        features: [
          { en: 'Moving between screens shows a loading indicator right away instead of seeming frozen', es: 'Al cambiar de pantalla se muestra un indicador de carga al instante en vez de parecer congelada' },
          { en: 'The ticket list opens faster: the ticket view and the editor load only when a ticket is opened', es: 'La lista de tickets abre más rápido: la vista del ticket y el editor se cargan solo al abrir un ticket' },
          { en: 'Logos, avatars and attachments are reused from the browser cache instead of downloading on every visit', es: 'Los logos, avatares y adjuntos se reutilizan desde la caché del navegador en vez de descargarse en cada visita' },
          { en: 'Fewer round trips to the server when the app and the API are on different domains', es: 'Menos viajes al servidor cuando la aplicación y la API están en dominios distintos' },
        ],
      },
    ],
  },
  {
    version: '1.32.0',
    date: '2026-10-09',
    categories: [
      {
        title: { en: 'Invitations', es: 'Invitaciones' },
        features: [
          { en: 'The inviter gets a notice in the app when an invitation of theirs expires, once, with a preference to turn it off', es: 'Quien invita recibe un aviso en la app cuando caduca una de sus invitaciones, una sola vez, con una preferencia para desactivarlo' },
          { en: 'Expired invitations no longer take up agent seats of the plan', es: 'Las invitaciones caducadas ya no ocupan plazas de agente del plan' },
          { en: 'Invitations to an email without an account use the workspace language, set in Settings → Email language; anyone with an account gets them in their own language', es: 'Las invitaciones a un email sin cuenta usan el idioma del espacio, en Ajustes → Idioma de los emails; quien ya tiene cuenta las recibe en su propio idioma' },
          { en: 'Clearer notices when an invitation email cannot be sent: what happened, what to do and the server answer', es: 'Avisos más claros cuando no se puede enviar una invitación: qué pasó, qué hacer y la respuesta del servidor' },
        ],
      },
      {
        title: { en: 'Tickets', es: 'Tickets' },
        features: [
          { en: 'Picking up a ticket now notifies like a status change and an assignment: emails, in-app notices and webhooks', es: 'Coger un ticket avisa ahora como un cambio de estado y una asignación: emails, avisos en la app y webhooks' },
          { en: 'Supervisors and agents see the SLA targets of the ticket', es: 'Supervisores y agentes ven los objetivos SLA del ticket' },
          { en: 'Followers show like the assignee, with their card and a link to their stats', es: 'Los seguidores se muestran como el asignado, con su tarjeta y enlace a sus estadísticas' },
          { en: 'Ticket categories have their own view and manage permissions; agents see them read-only', es: 'Las categorías de ticket tienen sus propios permisos de ver y gestionar; los agentes las ven en solo lectura' },
        ],
      },
      {
        title: { en: 'Mailboxes and email', es: 'Buzones y email' },
        features: [
          { en: 'Two mailboxes on the same inbox no longer lose emails meant for the other one', es: 'Dos buzones sobre la misma bandeja ya no pierden los correos destinados al otro' },
          { en: 'A notice when another mailbox already reads the same inbox, and when a sender password would travel unencrypted', es: 'Un aviso cuando otro buzón ya lee la misma bandeja, y cuando la contraseña de un remitente viajaría sin cifrar' },
        ],
      },
      {
        title: { en: 'Sessions and interface', es: 'Sesión e interfaz' },
        features: [
          { en: 'Without keep me signed in, the session ends when the browser closes, and stays across tabs; the choice is remembered', es: 'Sin mantener sesión iniciada, la sesión termina al cerrar el navegador y se mantiene entre pestañas; la elección se recuerda' },
          { en: 'Help text, badges and small labels are larger and easier to read', es: 'Los textos de ayuda, badges y etiquetas pequeñas son más grandes y fáciles de leer' },
          { en: 'After a deployment, an open tab reloads by itself instead of failing to open a screen', es: 'Tras un despliegue, una pestaña abierta recarga sola en vez de fallar al abrir una pantalla' },
          { en: 'The site root takes a signed-in user to the dashboard', es: 'La raíz del sitio lleva al panel a quien ya ha iniciado sesión' },
        ],
      },
      {
        title: { en: 'Audit log', es: 'Registro de auditoría' },
        features: [
          { en: 'Priority, status and role values are translated in the entry details', es: 'Los valores de prioridad, estado y rol se traducen en el detalle de las entradas' },
        ],
      },
    ],
  },
  {
    version: '1.31.0',
    date: '2026-10-09',
    categories: [
      {
        title: { en: 'Invitations', es: 'Invitaciones' },
        features: [
          { en: 'An expired invitation no longer blocks inviting the same email again: the new invitation replaces it', es: 'Una invitación caducada ya no impide volver a invitar al mismo email: la nueva la reemplaza' },
          { en: 'When an invitation email does not leave, the notice says why, in plain words and with the mail server answer', es: 'Cuando el email de una invitación no sale, el aviso dice por qué, en palabras claras y con la respuesta del servidor de correo' },
          { en: 'Resend is always in the invitation menu; without a mail server it renews the invitation and copies its new link', es: 'Reenviar está siempre en el menú de la invitación; sin servidor de correo renueva la invitación y copia su nuevo enlace' },
          { en: 'Inviting an email that already has a pending invitation offers to resend it', es: 'Invitar a un email que ya tiene una invitación pendiente ofrece reenviarla' },
          { en: 'The invite button and notices say how many invitations and to whom, and the list shows the last time each one was sent', es: 'El botón y los avisos de invitar dicen cuántas invitaciones y a quién, y la lista muestra la última vez que se envió cada una' },
          { en: 'Invitation emails are sent in the language of whoever invites', es: 'Los emails de invitación se envían en el idioma de quien invita' },
        ],
      },
      {
        title: { en: 'Mailboxes and email senders', es: 'Buzones y remitentes' },
        features: [
          { en: 'The connection test explains what to change: wrong username or password, a port that does not match the encryption, a server that does not exist or does not answer', es: 'La prueba de conexión explica qué cambiar: usuario o contraseña incorrectos, un puerto que no coincide con el cifrado, un servidor que no existe o no responde' },
          { en: 'A greyed-out save button says what is missing, and a changed field clears the previous test result', es: 'Un botón de guardar desactivado dice qué falta, y cambiar un campo borra el resultado de la prueba anterior' },
          { en: 'A new mailbox says that it starts paused and can be activated from the same notice', es: 'Un buzón nuevo avisa de que empieza pausado y se puede activar desde el mismo aviso' },
          { en: 'The server and port typed by hand are no longer overwritten by the automatic server detection', es: 'El servidor y el puerto escritos a mano ya no se sobrescriben con la detección automática del servidor' },
        ],
      },
      {
        title: { en: 'Audit log', es: 'Registro de auditoría' },
        features: [
          { en: 'Every email is recorded as sent or not sent, with recipients, subject, ticket, the server used and the reason it failed', es: 'Cada email queda registrado como enviado o no enviado, con destinatarios, asunto, ticket, el servidor usado y el motivo del fallo' },
          { en: 'Emails that left no trace are now recorded too: invitations, satisfaction surveys, password resets, email verification and workspace notices', es: 'Ahora también quedan registrados los emails que no dejaban rastro: invitaciones, encuestas de satisfacción, restablecer contraseña, verificación de email y avisos del espacio' },
          { en: 'A wider entry panel with a readable summary, translated fields and the technical ids folded away', es: 'Un panel de entrada más ancho, con un resumen legible, campos traducidos y los ids técnicos plegados' },
          { en: 'Supervisors and agents see the activity of the tickets they can see', es: 'Supervisores y agentes ven la actividad de los tickets que pueden ver' },
        ],
      },
      {
        title: { en: 'Permissions and interface', es: 'Permisos e interfaz' },
        features: [
          { en: 'Customers no longer fill the log with permission denials: each screen only asks for what the person may see', es: 'Los clientes ya no llenan el registro de permisos denegados: cada pantalla solo pide lo que la persona puede ver' },
          { en: 'Agents can read the tag list so they can tag tickets', es: 'Los agentes pueden leer la lista de etiquetas para etiquetar tickets' },
          { en: 'The sidebar no longer shows the workspace slug, and hides the block on a custom domain with a single workspace', es: 'La barra lateral ya no muestra el slug del espacio, y oculta el bloque en un dominio propio con un solo espacio' },
          { en: 'Keep me signed in shows how long it lasts', es: 'Mantener sesión iniciada muestra cuánto dura' },
        ],
      },
      {
        title: { en: 'Security', es: 'Seguridad' },
        features: [
          { en: 'Resending or cancelling an invitation only works on invitations of the workspace in use', es: 'Reenviar o cancelar una invitación solo funciona con invitaciones del espacio en uso' },
        ],
      },
    ],
  },
  {
    version: '1.30.1',
    date: '2026-10-07',
    categories: [
      {
        title: { en: 'Settings', es: 'Ajustes' },
        features: [
          { en: 'The ticket reference preview updates as you change the format or the prefix', es: 'La vista previa de la referencia de ticket se actualiza al cambiar el formato o el prefijo' },
          { en: 'Audit retention fields show each category minimum and correct a value below it as you type, without waiting for Save', es: 'Los campos de retención de auditoría muestran el mínimo de cada categoría y corrigen un valor inferior al escribirlo, sin esperar a Guardar' },
          { en: 'Automatic deletion of audit entries is now a simple switch, and shows the time it runs in your own time zone', es: 'El borrado automático de la auditoría es ahora un interruptor simple, y muestra la hora a la que se ejecuta en tu zona horaria' },
          { en: 'Clearer layout for converting existing tickets and for workspace creation when it is set by the server', es: 'Presentación más clara para convertir los tickets existentes y para la creación de espacios cuando la fija el servidor' },
        ],
      },
    ],
  },
  {
    version: '1.30.0',
    date: '2026-10-07',
    categories: [
      {
        title: { en: 'Ticket References', es: 'Referencias de Ticket' },
        features: [
          { en: 'Each ticket keeps the reference it was created with: changing the format or the prefix applies to new tickets only', es: 'Cada ticket conserva la referencia con la que se creó: cambiar el formato o el prefijo se aplica solo a los tickets nuevos' },
          { en: 'Existing tickets keep the reference they show today, so nothing already sent changes', es: 'Los tickets existentes conservan la referencia que muestran hoy, así que nada de lo ya enviado cambia' },
          { en: 'New option to convert existing tickets to the current format, confirmed with the workspace name and recorded in the audit log', es: 'Nueva opción para convertir los tickets existentes al formato actual, confirmada con el nombre del workspace y registrada en la auditoría' },
          { en: 'Imported tickets keep their original reference unless the workspace already uses it, and new tickets never repeat one', es: 'Los tickets importados conservan su referencia original salvo que el workspace ya la use, y los tickets nuevos nunca repiten una' },
        ],
      },
    ],
  },
  {
    version: '1.29.0',
    date: '2026-10-07',
    categories: [
      {
        title: { en: 'Ticket References', es: 'Referencias de Ticket' },
        features: [
          { en: 'Each workspace chooses how its ticket references look, in Settings → Ticket references. Sequential (TK-000042) stays the default', es: 'Cada workspace elige cómo se ven sus referencias de ticket, en Ajustes → Referencias de ticket. La secuencial (TK-000042) sigue siendo la opción por defecto' },
          { en: 'New random references such as TK-7QX4M2K, which reveal neither how many tickets there are nor their order, and cannot be guessed from one another', es: 'Nuevas referencias aleatorias como TK-7QX4M2K, que no revelan cuántos tickets hay ni su orden, y no se pueden adivinar unas a partir de otras' },
          { en: 'Random references end with a check character, so a mistyped reference does not lead to another ticket', es: 'Las referencias aleatorias terminan con un carácter de control, para que una referencia mal escrita no lleve a otro ticket' },
          { en: 'Each workspace can set its own prefix, such as SUP or ACME, instead of TK', es: 'Cada workspace puede usar su propio prefijo, como SUP o ACME, en lugar de TK' },
          { en: 'Search still finds a ticket by its earlier reference, so emails sent before a change keep working', es: 'La búsqueda sigue encontrando un ticket por su referencia anterior, así que los emails enviados antes de un cambio siguen sirviendo' },
          { en: 'The format travels with workspace exports, and an import can apply it', es: 'El formato viaja con las exportaciones del workspace, y una importación puede aplicarlo' },
        ],
      },
      {
        title: { en: 'API', es: 'API' },
        features: [
          { en: 'The ticketNumber field is now documented as an opaque reference in the workspace format: show it and search with it, but do not parse it', es: 'El campo ticketNumber queda documentado como una referencia opaca en el formato del workspace: muéstrala y busca con ella, pero no la interpretes' },
        ],
      },
    ],
  },
  {
    version: '1.28.0',
    date: '2026-10-07',
    categories: [
      {
        title: { en: 'Important Changes — Read Before Updating', es: 'Cambios Importantes — Léelos Antes de Actualizar' },
        features: [
          { en: 'Deleting a workspace no longer erases it at once: it is turned off and can be restored for 30 days, then it is erased for good together with its files. After that, its data only survives in your backups', es: 'Eliminar un workspace ya no lo borra al momento: se desactiva y se puede restaurar durante 30 días; después se borra definitivamente junto con sus archivos. A partir de ahí sus datos solo quedan en tus copias de seguridad' },
          { en: 'Audit log retention is off after updating: nothing is deleted until a system administrator turns it on in Administration → Settings', es: 'La retención del registro de auditoría está desactivada tras actualizar: no se borra nada hasta que un administrador del sistema la activa en Administración → Ajustes' },
          { en: 'Sign-ins, password resets, refused requests and API sessions are now filed under a new Security category. Older entries keep their previous category', es: 'Los inicios de sesión, restablecimientos de contraseña, peticiones rechazadas y sesiones por API pasan a una nueva categoría Seguridad. Las entradas anteriores conservan su categoría' },
        ],
      },
      {
        title: { en: 'Recoverable Workspace Deletion', es: 'Eliminación de Workspaces Recuperable' },
        features: [
          { en: 'The owner of a workspace can now delete it, not only system administrators. Admins of the workspace who are not its owner cannot', es: 'El dueño de un workspace puede eliminarlo, no solo los administradores del sistema. Los administradores del workspace que no son su dueño no pueden' },
          { en: 'Deleting asks you to type the name of the workspace to confirm', es: 'Eliminar pide escribir el nombre del workspace para confirmar' },
          { en: 'While deleted, the workspace is off everywhere: no access, no portal or custom domain, its mailboxes are not read and its API keys stop working. Its address stays reserved', es: 'Mientras está eliminado, el workspace está desactivado en todas partes: sin acceso, sin portal ni dominio propio, sus buzones no se leen y sus claves de API dejan de funcionar. Su dirección queda reservada' },
          { en: 'New Deleted workspaces page in your settings to restore yours, and a section in Administration → Workspaces to restore, export or erase any of them', es: 'Nueva página Workspaces eliminados en tus ajustes para restaurar los tuyos, y una sección en Administración → Workspaces para restaurar, exportar o borrar cualquiera' },
          { en: 'The owner and admins are told by email when a workspace is deleted or restored, and the owner gets a reminder three days before it is erased', es: 'El dueño y los administradores reciben un email cuando se elimina o se restaura un workspace, y el dueño un recordatorio tres días antes del borrado definitivo' },
        ],
      },
      {
        title: { en: 'Audit Log Retention', es: 'Retención del Registro de Auditoría' },
        features: [
          { en: 'Choose how long audit entries are kept per category, from 7 days to 10 years or forever. Defaults: email 30 days, security 90 days, everything else one year', es: 'Elige cuánto se conservan las entradas del registro por categoría, de 7 días a 10 años o siempre. Por defecto: email 30 días, seguridad 90 días y el resto un año' },
          { en: 'Retention is by age only, never by number of entries, so nobody can push entries out by generating more', es: 'La retención es solo por antigüedad, nunca por número de entradas, para que nadie pueda desplazar entradas generando más' },
          { en: 'Each workspace can keep its own history longer than the installation, never shorter', es: 'Cada workspace puede conservar su historial más tiempo que la instalación, nunca menos' },
          { en: 'Imported history counts from the day it was imported', es: 'El historial importado cuenta desde el día en que se importó' },
        ],
      },
      {
        title: { en: 'Audit Log', es: 'Registro de Auditoría' },
        features: [
          { en: 'Failed sign-ins are recorded, also for unknown addresses, with the connection IP, the IP reported by the proxy and the browser', es: 'Se registran los inicios de sesión fallidos, también con direcciones desconocidas, con la IP de la conexión, la IP indicada por el proxy y el navegador' },
          { en: 'Every request refused for lack of permission is recorded', es: 'Se registra cada petición rechazada por falta de permisos' },
          { en: 'Actions made with an API key show which key, and delegated sign-ins through the API are recorded', es: 'Las acciones hechas con una clave de API indican qué clave, y se registran los inicios de sesión delegados por la API' },
          { en: 'Many more actions are recorded, with their previous values: email rules, organizations and their members, logos, project categories, workspace settings, SLA, email sender, knowledge base, canned responses and custom fields', 'en-GB': 'Many more actions are recorded, with their previous values: email rules, organisations and their members, logos, project categories, workspace settings, SLA, email sender, knowledge base, canned responses and custom fields', es: 'Se registran muchas más acciones, con sus valores anteriores: reglas de email, organizaciones y sus miembros, logos, categorías de proyecto, ajustes del workspace, SLA, remitente de email, base de conocimiento, respuestas predefinidas y campos personalizados' },
          { en: 'Accounts and memberships created automatically (by email, portal, on behalf of someone or first Google sign-in) are recorded with how they came to be', es: 'Las cuentas y membresías creadas automáticamente (por email, portal, en nombre de otro o primer acceso con Google) se registran indicando su origen' },
          { en: 'Mailbox checks only leave an entry when they bring mail or something fails, instead of two entries every few seconds', es: 'Las consultas de buzón solo dejan una entrada cuando traen correo o algo falla, en vez de dos entradas cada pocos segundos' },
          { en: 'Ticket activity now shows portal replies, attachments and tickets and replies that arrived by email', es: 'La actividad del ticket muestra ahora las respuestas del portal, los adjuntos y los tickets y respuestas llegados por email' },
          { en: 'Imported history is marked as imported and can no longer pass for activity of this installation', es: 'El historial importado queda marcado como importado y ya no puede pasar por actividad de esta instalación' },
          { en: 'Clearer log: complete filters, readable names for actions, entity types, roles and changed fields, and former members shown by name', es: 'Registro más claro: filtros completos, nombres legibles de acciones, tipos de entidad, roles y campos cambiados, y los exmiembros aparecen con su nombre' },
        ],
      },
      {
        title: { en: 'Security', es: 'Seguridad' },
        features: [
          { en: 'Webhook addresses are recorded by their host only, since some carry their secret in the path', es: 'Las direcciones de webhook se registran solo por su dominio, porque algunas llevan su secreto en la ruta' },
          { en: 'Survey and upload tokens are no longer stored in the audit log', es: 'Los tokens de encuestas y de subidas ya no se guardan en el registro' },
        ],
      },
      {
        title: { en: 'Fixes', es: 'Correcciones' },
        features: [
          { en: 'A malformed SLA policy is rejected with a clear message instead of an error, and only the known priorities are stored', es: 'Una política de SLA mal formada se rechaza con un mensaje claro en lugar de un error, y solo se guardan las prioridades conocidas' },
          { en: 'Mailbox imports are recorded when they finish, with how many messages they handled', es: 'Las importaciones de buzón se registran al terminar, con cuántos mensajes trataron' },
        ],
      },
    ],
  },
  {
    version: '1.27.1',
    date: '2026-10-06',
    categories: [
      {
        title: { en: 'Improvements', es: 'Mejoras' },
        features: [
          { en: 'Products built on Open Helpdesk can show their own versions on the Updates page, with the core presented as their base', es: 'Los productos construidos sobre Open Helpdesk pueden mostrar sus propias versiones en la página de Actualizaciones, con el core presentado como su base' },
        ],
      },
    ],
  },
  {
    version: '1.27.0',
    date: '2026-10-06',
    categories: [
      {
        title: { en: 'Web Analytics for Workspaces', es: 'Analítica Web por Workspace' },
        features: [
          { en: 'Each workspace can send its analytics to its own Matomo, set up by its admins in Settings → Analytics', es: 'Cada workspace puede enviar su analítica a su propio Matomo, configurado por sus administradores en Ajustes → Analítica' },
          { en: 'The workspace receives only its own pages and events: portal, knowledge base and its dashboard, never anything outside it', es: 'El workspace recibe solo sus propias páginas y eventos: portal, base de conocimiento y su panel, nunca nada ajeno' },
          { en: 'On a custom domain every page counts for its workspace, login and legal pages included', es: 'En un dominio propio todas las páginas cuentan para su workspace, incluidos el acceso y las páginas legales' },
          { en: 'New workspace option Share usage with Open Helpdesk, on by default. Turned off, the installation analytics is absent from that workspace and from its whole custom domain', es: 'Nueva opción del workspace Compartir uso con Open Helpdesk, activada por defecto. Si se desactiva, la analítica de la instalación desaparece de ese workspace y de todo su dominio propio' },
          { en: 'The cookie banner and the privacy policy say who measures each page: the installation, the workspace or both', es: 'El aviso de cookies y la política de privacidad indican quién mide cada página: la instalación, el workspace o ambos' },
          { en: 'Workspace exports carry the analytics settings, and an import can overwrite them', es: 'Las exportaciones de workspace incluyen los ajustes de analítica, y una importación puede sobrescribirlos' },
        ],
      },
      {
        title: { en: 'Security', es: 'Seguridad' },
        features: [
          { en: 'The Matomo tracker is served by the installation itself: no script is ever loaded from an analytics server', es: 'El script de Matomo lo sirve la propia instalación: nunca se carga código desde un servidor de analítica' },
        ],
      },
      {
        title: { en: 'Fixes', es: 'Correcciones' },
        features: [
          { en: 'The analytics settings pages show why a value was rejected', es: 'Las páginas de ajustes de analítica muestran por qué se rechazó un valor' },
        ],
      },
    ],
  },
  {
    version: '1.26.0',
    date: '2026-10-06',
    categories: [
      {
        title: { en: 'Important Changes — Read Before Updating', es: 'Cambios Importantes — Léelos Antes de Actualizar' },
        features: [
          { en: 'Web analytics is now configured in Administration → Analytics. The VITE_UMAMI_URL and VITE_UMAMI_WEBSITE_ID build variables are no longer read', es: 'La analítica web se configura ahora en Administración → Analítica. Las variables de compilación VITE_UMAMI_URL y VITE_UMAMI_WEBSITE_ID dejan de leerse' },
        ],
      },
      {
        title: { en: 'Web Analytics', es: 'Analítica Web' },
        features: [
          { en: 'Measure how your installation is used with your own Matomo server, set up from Administration → Analytics without rebuilding anything', es: 'Mide cómo se usa tu instalación con tu propio servidor Matomo, configurado desde Administración → Analítica sin recompilar nada' },
          { en: 'Every page change is measured, reported only as a route pattern: never real addresses, identifiers or access tokens', es: 'Se mide cada cambio de página, enviado solo como patrón de ruta: nunca direcciones reales, identificadores ni tokens de acceso' },
          { en: 'Optional cookies with a consent banner. Until visitors accept, or if they reject, measurement continues without cookies', es: 'Cookies opcionales con aviso de consentimiento. Hasta que el visitante acepta, o si las rechaza, la medición sigue sin cookies' },
          { en: 'The privacy policy describes the active analytics configuration automatically', es: 'La política de privacidad describe automáticamente la configuración de analítica activa' },
          { en: 'Optional product events such as ticket created or workspace created, with short technical labels only', es: 'Eventos de producto opcionales, como ticket creado o workspace creado, solo con etiquetas técnicas breves' },
          { en: 'Analytics settings changes are recorded in the system log', es: 'Los cambios en los ajustes de analítica quedan en el registro del sistema' },
        ],
      },
      {
        title: { en: 'Fixes', es: 'Correcciones' },
        features: [
          { en: 'Editing a contact explains when its name cannot be changed because it also belongs to another workspace', es: 'Al editar un contacto se explica cuándo no se puede cambiar su nombre porque también pertenece a otro workspace' },
        ],
      },
    ],
  },
  {
    version: '1.25.3',
    date: '2026-10-05',
    categories: [
      {
        title: { en: 'Security', es: 'Seguridad' },
        features: [
          { en: 'A member can only be assigned an organization of the same workspace', 'en-GB': 'A member can only be assigned an organisation of the same workspace', es: 'A un miembro solo se le puede asignar una organización del mismo workspace' },
          { en: 'A contact can only be renamed from a workspace it belongs to, and not when it also belongs to another workspace', es: 'Un contacto solo se puede renombrar desde un workspace al que pertenece, y no si también pertenece a otro workspace' },
        ],
      },
    ],
  },
  {
    version: '1.25.2',
    date: '2026-10-05',
    categories: [
      {
        title: { en: 'Fixes', es: 'Correcciones' },
        features: [
          { en: 'The Updates page shows the Open Helpdesk version you run again, instead of always reporting a development build', es: 'La página de Actualizaciones vuelve a mostrar la versión de Open Helpdesk que tienes instalada, en lugar de indicar siempre una versión de desarrollo' },
        ],
      },
    ],
  },
  {
    version: '1.25.1',
    date: '2026-10-05',
    categories: [
      {
        title: { en: 'API Documentation', es: 'Documentación de la API' },
        features: [
          { en: 'New API documentation at /docs on every installation, linked from Settings → API Keys', es: 'Nueva documentación de la API en /docs de cada instalación, enlazada desde Ajustes → API Keys' },
          { en: 'Guides for getting started, authentication, scopes, rate limits, errors, delegated sign-in and webhooks, in English and Spanish', es: 'Guías de primeros pasos, autenticación, permisos, límites, errores, acceso delegado y webhooks, en inglés y español' },
          { en: 'The endpoint reference is built from your own installation, with code samples and a built-in request tester', es: 'La referencia de endpoints se genera desde tu propia instalación, con ejemplos de código y un probador de peticiones integrado' },
          { en: 'The OpenAPI document is available at /api/v1/openapi.json to generate API clients', es: 'El documento OpenAPI está disponible en /api/v1/openapi.json para generar clientes de la API' },
        ],
      },
      {
        title: { en: 'Webhooks', es: 'Webhooks' },
        features: [
          { en: 'Ticket updated and ticket deleted webhooks are now delivered, with the fields that changed', es: 'Los webhooks de ticket actualizado y ticket eliminado ahora se envían, con los campos que cambiaron' },
          { en: 'Ticket created webhooks report the real channel, so tickets created through the API are no longer reported as created in the app', es: 'Los webhooks de ticket creado indican el canal real, así los tickets creados por la API ya no aparecen como creados en la app' },
        ],
      },
      {
        title: { en: 'Fixes', es: 'Correcciones' },
        features: [
          { en: 'The Updates page no longer shows a development build right after a new release is published', es: 'La página de Actualizaciones ya no muestra una versión de desarrollo justo después de publicarse una release' },
        ],
      },
    ],
  },
  {
    version: '1.25.0',
    date: '2026-10-04',
    categories: [
      {
        title: { en: 'Important Changes — Read Before Updating', es: 'Cambios Importantes — Léelos Antes de Actualizar' },
        features: [
          { en: 'Sign-in with Microsoft has been removed. Users who signed in that way can use "Forgot password" to set a password', es: 'Se elimina el inicio de sesión con Microsoft. Quien entraba así puede usar "¿Olvidaste tu contraseña?" para crear una' },
          { en: 'API keys now work only on the public API (/api/v1), and stop working when the person who created them is deactivated', es: 'Las claves de API solo funcionan en la API pública (/api/v1), y dejan de funcionar si se desactiva a quien las creó' },
          { en: 'API keys are not included when a workspace is migrated: create new keys in the destination and update your integrations', es: 'Las claves de API no se incluyen al migrar un workspace: crea claves nuevas en el destino y actualiza tus integraciones' },
          { en: 'New passwords must have between 8 and 128 characters. Existing passwords keep working', es: 'Las contraseñas nuevas deben tener entre 8 y 128 caracteres. Las contraseñas actuales siguen funcionando' },
          { en: 'Workspace admins who are not system admins must verify custom domains through DNS', es: 'Los administradores de workspace que no son administradores del sistema deben verificar los dominios propios por DNS' },
          { en: 'Accounts created by an import no longer get a shared default password: they receive an email to set their own', es: 'Las cuentas creadas por una importación ya no reciben una contraseña común por defecto: reciben un email para crear la suya' },
          { en: 'Workspace exports are now encrypted .ohd files protected by a password. Older JSON exports can still be imported', es: 'Las exportaciones de workspace son ahora archivos .ohd cifrados con contraseña. Las exportaciones JSON anteriores se siguen pudiendo importar' },
          { en: 'New settings: ATTACHMENT_MAX_SIZE_MB (default 25), WORKSPACE_IMPORT_MAX_MB (2048), WORKSPACE_IMPORT_MAX_FILE_MB (512) and WORKSPACE_IMPORT_URL_TIMEOUT_SECONDS (600). With filesystem storage and the API on its own domain, set API_URL so file links point at it', es: 'Nuevos ajustes: ATTACHMENT_MAX_SIZE_MB (25 por defecto), WORKSPACE_IMPORT_MAX_MB (2048), WORKSPACE_IMPORT_MAX_FILE_MB (512) y WORKSPACE_IMPORT_URL_TIMEOUT_SECONDS (600). Con almacenamiento en disco y la API en su propio dominio, define API_URL para que los enlaces de archivos apunten a ella' },
        ],
      },
      {
        title: { en: 'Security', es: 'Seguridad' },
        features: [
          { en: 'Workspace isolation reviewed end to end: tickets, comments, attachments, mailboxes, transfers, followers and reports only reach data of your own workspace', es: 'Revisión completa del aislamiento entre workspaces: tickets, comentarios, adjuntos, buzones, transferencias, seguidores e informes solo llegan a datos de tu propio workspace' },
          { en: 'Permissions are enforced on every ticket action, including followers, pickup, transfers, edit history and creating tickets on behalf of someone', es: 'Los permisos se aplican en todas las acciones de ticket, incluidos seguidores, tomar tickets, transferencias, historial de ediciones y crear tickets en nombre de otra persona' },
          { en: 'Supervisors can no longer invite admins, and the instance-wide user list is visible only to system admins', es: 'Los supervisores ya no pueden invitar administradores, y la lista de usuarios de la instancia solo la ven los administradores del sistema' },
          { en: 'Sign-in links, OAuth codes and password reset links work only once, and OAuth sign-in is bound to the browser that started it', es: 'Los enlaces de acceso, los códigos OAuth y los enlaces de restablecimiento sirven una sola vez, y el inicio con OAuth queda ligado al navegador que lo empezó' },
          { en: 'Stored content, names and emails can no longer carry scripts or disguised links', es: 'El contenido guardado, los nombres y los emails ya no pueden llevar scripts ni enlaces disfrazados' },
          { en: 'The public portal can no longer be used to act as an existing account', es: 'El portal público ya no se puede usar para actuar como una cuenta existente' },
          { en: 'Uploads are size-limited while they arrive, and served files can no longer run in the browser', es: 'Las subidas se limitan en tamaño mientras llegan, y los archivos servidos ya no pueden ejecutarse en el navegador' },
          { en: 'The AI assistant can only be used by members of the workspace it belongs to', es: 'El asistente de IA solo lo pueden usar los miembros de su workspace' },
        ],
      },
      {
        title: { en: 'Workspace Migration', es: 'Migración de Workspaces' },
        features: [
          { en: 'Exports include everything: tickets with their department, project, organization and source, comments, edit history, attachments, organizations, departments, projects, knowledge base, custom fields, mailboxes, email rules, webhooks and settings', 'en-GB': 'Exports include everything: tickets with their department, project, organisation and source, comments, edit history, attachments, organisations, departments, projects, knowledge base, custom fields, mailboxes, email rules, webhooks and settings', es: 'Las exportaciones lo incluyen todo: tickets con su departamento, proyecto, organización y origen, comentarios, historial de ediciones, adjuntos, organizaciones, departamentos, proyectos, base de conocimiento, campos personalizados, buzones, reglas de email, webhooks y ajustes' },
          { en: 'Attachments and logos travel inside the encrypted file and are copied as new files on import', es: 'Los adjuntos y logos viajan dentro del archivo cifrado y se copian como archivos nuevos al importar' },
          { en: 'Optionally include credentials (mailbox and email sender passwords, webhook secrets) when exporting', es: 'Opcionalmente, incluye las credenciales (contraseñas de buzones y del remitente, secretos de webhooks) al exportar' },
          { en: 'Before importing, see what the file brings and choose which settings to overwrite: palette, SLA, description, branding, name, email sender and custom domain', es: 'Antes de importar, ve qué trae el archivo y elige qué ajustes sobrescribir: paleta, SLA, descripción, marca, nombre, remitente de email y dominio propio' },
          { en: 'Mailboxes arrive paused and webhooks disabled, so two installations never read the same inbox or fire the same webhook', es: 'Los buzones llegan pausados y los webhooks desactivados, para que dos instalaciones nunca lean el mismo buzón ni disparen el mismo webhook' },
          { en: 'Importing the same file again never duplicates anything, even after renames, and can complete tickets that already exist without changing what they have', es: 'Importar el mismo archivo otra vez no duplica nada, aunque se hayan renombrado cosas, y puede completar tickets que ya existen sin cambiar lo que tienen' },
          { en: 'Deactivated users stay deactivated after an import', es: 'Los usuarios desactivados siguen desactivados tras una importación' },
          { en: 'Import by link accepts only Open Helpdesk export links', es: 'La importación por enlace solo acepta enlaces de exportación de Open Helpdesk' },
          { en: 'Clear messages for wrong passwords, damaged files and invalid content, and a summary of what was imported, skipped or completed', es: 'Mensajes claros ante contraseñas incorrectas, archivos dañados o contenido no válido, y un resumen de lo importado, omitido o completado' },
          { en: 'Exports, export links and imports — including failed ones — are recorded in the audit log', es: 'Las exportaciones, los enlaces de exportación y las importaciones, también las fallidas, quedan en el registro de auditoría' },
        ],
      },
      {
        title: { en: 'Tickets & Portal', es: 'Tickets y Portal' },
        features: [
          { en: 'Customers see the names of the people handling their ticket', es: 'Los clientes ven el nombre de quienes atienden su ticket' },
          { en: 'Users can choose the category of a new ticket', es: 'Los usuarios pueden elegir la categoría de un ticket nuevo' },
          { en: 'The project picked when creating a ticket is saved', es: 'Se guarda el proyecto elegido al crear un ticket' },
          { en: 'The team is notified when a customer replies from the portal tracking page', es: 'Se avisa al equipo cuando un cliente responde desde la página de seguimiento del portal' },
          { en: 'The portal tracking page correctly shows who opened the ticket and their own comments', es: 'La página de seguimiento del portal muestra bien el nombre de quien abrió el ticket y sus propios comentarios' },
          { en: 'New permissions to manage followers and to create tickets on behalf of someone', es: 'Nuevos permisos para gestionar seguidores y crear tickets en nombre de otra persona' },
        ],
      },
      {
        title: { en: 'Fixes', es: 'Correcciones' },
        features: [
          { en: 'Editing a mailbox no longer switches off its post-processing', es: 'Editar un buzón ya no desactiva su post-procesado' },
          { en: 'New-ticket emails show the category name', es: 'Los emails de ticket nuevo muestran el nombre de la categoría' },
          { en: 'Report date ranges follow your time zone', es: 'Los rangos de fechas de los informes siguen tu zona horaria' },
          { en: 'Invitation emails are checked before sending, so one wrong address no longer fails the whole batch', es: 'Los emails de invitación se comprueban antes de enviar, así una dirección errónea ya no hace fallar todo el lote' },
          { en: 'Filesystem storage works with the Docker image', es: 'El almacenamiento en disco funciona con la imagen Docker' },
        ],
      },
      {
        title: { en: 'Performance & Operations', es: 'Rendimiento y Operaciones' },
        features: [
          { en: 'Faster workspace listings in large installations', es: 'Listados por workspace más rápidos en instalaciones grandes' },
          { en: 'Pages load on demand, so the app starts faster', es: 'Las páginas se cargan bajo demanda, así la app arranca más rápido' },
          { en: 'Release images are built only after typecheck and tests pass', es: 'Las imágenes de release se construyen solo si pasan el typecheck y los tests' },
        ],
      },
    ],
  },
  {
    version: '1.24.1',
    date: '2026-10-02',
    categories: [
      {
        title: { en: 'Update Management', es: 'Gestión de Actualizaciones' },
        features: [
          { en: 'The Updates page shows the product version you are running, or that it is a development build when its components match no release', es: 'La página de Actualizaciones muestra la versión del producto que tienes instalada, o que es una versión de desarrollo si sus componentes no coinciden con ninguna release' },
          { en: 'Component versions are reported correctly by every build of the core, including products built on top of it', es: 'Las versiones de los componentes se informan correctamente en cualquier build del core, incluidos los productos construidos sobre él' },
        ],
      },
    ],
  },
  {
    version: '1.24.0',
    date: '2026-09-29',
    categories: [
      {
        title: { en: 'Sign-in & Sessions', es: 'Inicio de Sesión y Sesiones' },
        features: [
          { en: 'New "Keep me signed in" option — stay signed in for 30 days, extended every time you use the app', es: 'Nueva opción "Mantener sesión iniciada" — sigue conectado 30 días, que se renuevan cada vez que usas la app' },
          { en: 'Sessions renew silently in the background — no more requests failing after a while with the tab open', es: 'Las sesiones se renuevan solas en segundo plano — se acabaron las peticiones que fallaban tras un rato con la pestaña abierta' },
          { en: 'When a session does end, you are sent to sign in and brought back to the page you were on', es: 'Si una sesión termina, te lleva a iniciar sesión y te devuelve a la página donde estabas' },
          { en: 'Changing your password signs you out of every other device; resetting it signs you out everywhere', es: 'Cambiar tu contraseña cierra la sesión en los demás dispositivos; restablecerla la cierra en todos' },
          { en: 'Signing out now also ends the session on the server', es: 'Cerrar sesión ahora también termina la sesión en el servidor' },
          { en: 'Links for password reset and email verification can no longer be used to access the account', es: 'Los enlaces para restablecer la contraseña y verificar el email ya no sirven para acceder a la cuenta' },
        ],
      },
      {
        title: { en: 'Ticket Workflow', es: 'Flujo de Tickets' },
        features: [
          { en: 'Pick up an open ticket straight into the status you choose — also available to supervisors and admins', es: 'Toma un ticket abierto directamente en el estado que elijas — también disponible para supervisores y administradores' },
          { en: 'Agents change the status only of tickets assigned to them — open tickets are picked up instead, so none is left without an owner', es: 'Los agentes solo cambian el estado de los tickets asignados a ellos — los abiertos se toman, así ninguno queda sin responsable' },
          { en: 'Agents can discard an open ticket straight from the queue (spam, duplicates) — the audit log records who did it and why', es: 'Los agentes pueden descartar un ticket abierto desde la cola (spam, duplicados) — el registro de auditoría guarda quién y por qué' },
          { en: 'Only admins and supervisors can delete tickets', es: 'Solo administradores y supervisores pueden eliminar tickets' },
          { en: 'Bulk status changes report which tickets could not be updated and keep them selected', es: 'Los cambios de estado masivos indican qué tickets no se pudieron actualizar y los mantienen seleccionados' },
          { en: 'Ticket references shown as TK-000042; sort the list by number, organization and department', 'en-GB': 'Ticket references shown as TK-000042; sort the list by number, organisation and department', es: 'Referencias de ticket con formato TK-000042; ordena la lista por número, organización y departamento' },
          { en: 'Redesigned ticket detail — sticky header with an actions menu, properties grouped in one card and times in their own', es: 'Detalle de ticket rediseñado — cabecera fija con menú de acciones, propiedades agrupadas en una tarjeta y tiempos en otra' },
          { en: 'See who resolved a ticket in its details', es: 'Ve quién resolvió un ticket en sus detalles' },
          { en: 'Department column in the ticket list; status tabs (active, resolved, discarded) moved into the Filters popover', es: 'Columna de departamento en la lista de tickets; las pestañas de estado (activos, resueltos, descartados) pasan al panel de Filtros' },
          { en: 'Faster ticket lists in large workspaces', es: 'Listas de tickets más rápidas en workspaces grandes' },
        ],
      },
      {
        title: { en: 'Notifications & Live Updates', es: 'Notificaciones y Tiempo Real' },
        features: [
          { en: 'New "Needs an assignee" alert when a ticket is left pending or in progress with nobody assigned — can be muted in your preferences', es: 'Nuevo aviso "Sin asignar" cuando un ticket queda pendiente o en curso sin nadie asignado — se puede silenciar en tus preferencias' },
          { en: 'The notification bell shows the ticket title instead of a comment preview', es: 'La campana de notificaciones muestra el título del ticket en lugar de un extracto del comentario' },
          { en: 'Live updates now connect on installations served under /api, where they previously failed', es: 'Las actualizaciones en tiempo real ahora conectan en instalaciones servidas bajo /api, donde antes fallaban' },
          { en: 'Live updates require signing in and only reach members of the workspace', es: 'Las actualizaciones en tiempo real requieren sesión iniciada y solo llegan a los miembros del workspace' },
        ],
      },
      {
        title: { en: 'Profiles & Avatars', es: 'Perfiles y Avatares' },
        features: [
          { en: 'Upload a profile picture — shown in the navbar, tickets, comments, members and stats', es: 'Sube una foto de perfil — se muestra en la barra superior, tickets, comentarios, miembros y estadísticas' },
        ],
      },
      {
        title: { en: 'Audit Log', es: 'Registro de Auditoría' },
        features: [
          { en: 'Search the audit log, including entry details, with matches highlighted', es: 'Busca en el registro de auditoría, incluidos los detalles de cada entrada, con las coincidencias resaltadas' },
          { en: 'Multi-select filters with search and select-all on every dimension', es: 'Filtros de selección múltiple con búsqueda y "seleccionar todo" en todas las dimensiones' },
          { en: 'Routine entries are hidden by default in the workspace audit log', es: 'Las entradas rutinarias se ocultan por defecto en el registro de auditoría del workspace' },
        ],
      },
      {
        title: { en: 'Email & Mailboxes', es: 'Email y Buzones' },
        features: [
          { en: 'Choose what happens to imported emails — mark as read or move to a folder', es: 'Elige qué pasa con los emails importados — marcarlos como leídos o moverlos a una carpeta' },
          { en: 'Email rules can be scoped to a mailbox, with a one-click filter for no-reply and bounce messages', es: 'Las reglas de email pueden limitarse a un buzón, con un filtro de un clic para mensajes no-reply y rebotes' },
          { en: 'Invitation and welcome emails include the workspace link', es: 'Los emails de invitación y bienvenida incluyen el enlace al workspace' },
        ],
      },
      {
        title: { en: 'Workspaces & Administration', es: 'Workspaces y Administración' },
        features: [
          { en: 'Clean workspace slugs with a live availability check and suggestions', es: 'Slugs de workspace limpios con comprobación de disponibilidad en vivo y sugerencias' },
          { en: 'The last system admin can no longer be demoted or deactivated', es: 'El último administrador del sistema ya no puede ser degradado ni desactivado' },
          { en: 'Default privacy and terms pages, linked from the login page, and a cookie consent banner', es: 'Páginas de privacidad y términos por defecto, enlazadas desde el inicio de sesión, y un aviso de consentimiento de cookies' },
        ],
      },
      {
        title: { en: 'Fixes', es: 'Correcciones' },
        features: [
          { en: 'Changing the organization or project of a ticket is saved again', 'en-GB': 'Changing the organisation or project of a ticket is saved again', es: 'Cambiar la organización o el proyecto de un ticket vuelve a guardarse' },
          { en: 'Discarding a ticket from its status menu asks for a reason instead of failing', es: 'Descartar un ticket desde su menú de estado pide un motivo en lugar de fallar' },
          { en: 'Opening Edit from the actions menu loads the current values of the ticket', es: 'Abrir Editar desde el menú de acciones carga los valores actuales del ticket' },
          { en: 'Inactive mailboxes are no longer polled, and their poll and import actions are hidden', es: 'Los buzones inactivos ya no se consultan, y sus acciones de consultar e importar se ocultan' },
          { en: 'Escape and scroll lock only affect the topmost dialog', es: 'Escape y el bloqueo de scroll solo afectan al diálogo superior' },
          { en: 'Update notifications read the installed version correctly', es: 'Las notificaciones de actualización leen correctamente la versión instalada' },
        ],
      },
      {
        title: { en: 'Self-hosting', es: 'Instalación Propia' },
        features: [
          { en: 'nginx must forward websocket upgrades on /api for live updates to use websockets — the installer does it, and the updater tells you if an install is missing it', es: 'nginx debe reenviar el upgrade a websocket en /api para que el tiempo real use websockets — el instalador lo configura y el actualizador avisa si falta' },
          { en: 'JWT_EXPIRATION is renamed to API_TOKEN_EXCHANGE_EXPIRATION (the old name still works); new SESSION_* settings control session lifetimes', es: 'JWT_EXPIRATION pasa a llamarse API_TOKEN_EXCHANGE_EXPIRATION (el nombre anterior sigue funcionando); las nuevas variables SESSION_* controlan la duración de las sesiones' },
        ],
      },
    ],
  },
  {
    version: '1.23.0',
    date: '2026-09-02',
    categories: [
      {
        title: { en: 'Roles & Members', es: 'Roles y Miembros' },
        features: [
          { en: '"Reporter" role renamed to "User" — clearer terminology across the entire platform', es: 'Rol "Reportero" renombrado a "Usuario" — terminología más clara en toda la plataforma' },
          { en: '"Team" section renamed to "Members" — now clearly represents workspace staff', es: 'Sección "Equipo" renombrada a "Miembros" — ahora representa claramente al personal del workspace' },
          { en: 'Add Member now defaults to "Agent" role — "User" role is managed from Contacts', es: 'Agregar Miembro ahora usa "Agente" por defecto — el rol "Usuario" se gestiona desde Contactos' },
          { en: 'New "Invite Contact" button in Contacts page — invite end-users directly', es: 'Nuevo botón "Invitar Contacto" en la página de Contactos — invita usuarios finales directamente' },
        ],
      },
      {
        title: { en: 'Branding', es: 'Marca' },
        features: [
          { en: 'New "Icon" field in branding — square image displayed in the sidebar and as browser favicon', es: 'Nuevo campo "Icono" en marca — imagen cuadrada que se muestra en la barra lateral y como favicon del navegador' },
          { en: 'Icon available in both system branding and workspace branding', es: 'Icono disponible tanto en marca del sistema como en marca del workspace' },
          { en: 'Browser tab favicon updates dynamically when an icon is configured', es: 'El favicon de la pestaña del navegador se actualiza dinámicamente cuando se configura un icono' },
        ],
      },
      {
        title: { en: 'Custom Domains', es: 'Dominios Personalizados' },
        features: [
          { en: 'Administration settings are now hidden when accessing through a custom domain — manage your host from the main domain', es: 'La configuración de administración ahora se oculta al acceder a través de un dominio personalizado — administra el host desde el dominio principal' },
        ],
      },
    ],
  },
  {
    version: '1.22.0',
    date: '2026-09-01',
    categories: [
      {
        title: { en: 'Update Management', es: 'Gestión de Actualizaciones' },
        features: [
          { en: 'New "Updates" page in Administration — see current versions, latest release, and component versions at a glance', es: 'Nueva página "Actualizaciones" en Administración — ve versiones actuales, último release y versiones de componentes de un vistazo' },
          { en: 'Upgrade notifications — get notified via email or in-app when a new version is available', es: 'Notificaciones de actualización — recibe notificaciones por email o en la app cuando hay una nueva versión disponible' },
          { en: 'System-level and per-user notification toggles for upgrade alerts', es: 'Toggles de notificación a nivel de sistema y por usuario para alertas de actualización' },
          { en: 'Pre-release indicator when running ahead of the latest stable release', es: 'Indicador de pre-release cuando se ejecuta una versión adelante del último release estable' },
        ],
      },
      {
        title: { en: 'Knowledge Base Improvements', es: 'Mejoras en Base de Conocimiento' },
        features: [
          { en: 'Help Center now respects dark mode and workspace color palette', 'en-GB': 'Help Centre now respects dark mode and workspace colour palette', es: 'El Centro de Ayuda ahora respeta el modo oscuro y la paleta de colores del workspace' },
          { en: 'Error states with retry button when articles fail to load', es: 'Estados de error con botón de reintentar cuando los artículos no cargan' },
          { en: 'Help Center fully translated to Spanish', 'en-GB': 'Help Centre fully translated to Spanish', es: 'Centro de Ayuda completamente traducido al español' },
        ],
      },
      {
        title: { en: 'Usability & Quality', es: 'Usabilidad y Calidad' },
        features: [
          { en: 'Clicking a form label now focuses the corresponding field — including rich text editors', es: 'Hacer click en un label de formulario ahora enfoca el campo correspondiente — incluyendo editores de texto enriquecido' },
          { en: 'Unsaved changes warning when closing forms — prevents accidental data loss', es: 'Advertencia de cambios sin guardar al cerrar formularios — previene pérdida accidental de datos' },
          { en: 'Keyboard focus stays trapped inside dialogs (Tab cannot escape to background)', es: 'El foco del teclado permanece dentro de los diálogos (Tab no puede escapar al fondo)' },
          { en: 'Tag deletion now requires confirmation', es: 'La eliminación de etiquetas ahora requiere confirmación' },
          { en: 'Email Rules are now restricted to users with settings permissions', es: 'Las Reglas de Email ahora están restringidas a usuarios con permisos de configuración' },
          { en: 'Full Spanish translation for all error messages and system logs', es: 'Traducción completa al español de todos los mensajes de error y logs del sistema' },
        ],
      },
    ],
  },
  {
    version: '1.21.0',
    date: '2026-08-29',
    categories: [
      {
        title: { en: 'Comment & Description Editing', es: 'Edición de Comentarios y Descripción' },
        features: [
          { en: 'Edit your comments and ticket descriptions after posting — with full rich text support', es: 'Edita tus comentarios y descripciones de tickets después de publicarlos — con soporte completo de texto enriquecido' },
          { en: 'Version history for edits — see who changed what and when', es: 'Historial de versiones para ediciones — ve quién cambió qué y cuándo' },
          { en: '"Edited" indicator on modified comments and descriptions', es: 'Indicador "Editado" en comentarios y descripciones modificados' },
        ],
      },
      {
        title: { en: 'Ticket Improvements', es: 'Mejoras en Tickets' },
        features: [
          { en: 'Ticket creation now validates title (min 3 characters) and requires a description', es: 'La creación de tickets ahora valida el título (mín 3 caracteres) y requiere una descripción' },
          { en: 'Project selector in ticket detail sidebar — change project and see categories update', es: 'Selector de proyecto en el sidebar del ticket — cambia el proyecto y ve las categorías actualizarse' },
          { en: 'Picking up or changing status from "open" now auto-assigns the ticket to you', es: 'Tomar o cambiar estado desde "abierto" ahora auto-asigna el ticket a ti' },
        ],
      },
    ],
  },
  {
    version: '1.20.0',
    date: '2026-08-28',
    categories: [
      {
        title: { en: 'Projects', es: 'Proyectos' },
        features: [
          { en: 'Create projects to organize tickets by area of work within a workspace', 'en-GB': 'Create projects to organise tickets by area of work within a workspace', es: 'Crea proyectos para organizar tickets por área de trabajo dentro de un workspace' },
          { en: 'Each project selects which categories are available for its tickets', es: 'Cada proyecto selecciona qué categorías están disponibles para sus tickets' },
          { en: 'Project filter in ticket list for quick switching between projects', es: 'Filtro de proyectos en la lista de tickets para cambiar rápidamente entre proyectos' },
          { en: 'Assign tickets to a project from the create form and detail view', es: 'Asigna tickets a un proyecto desde el formulario de creación y la vista de detalle' },
        ],
      },
      {
        title: { en: 'Dynamic Categories', es: 'Categorías Dinámicas' },
        features: [
          { en: 'Create custom ticket categories with name, slug, and color', 'en-GB': 'Create custom ticket categories with name, slug, and colour', es: 'Crea categorías de tickets personalizadas con nombre, slug y color' },
          { en: 'Categories are shared across the workspace — projects select which ones they use', es: 'Las categorías se comparten en todo el workspace — los proyectos seleccionan cuáles usan' },
          { en: 'Default categories (Bug, Feature Request, Issue, Task) are created automatically', es: 'Las categorías por defecto (Bug, Solicitud, Incidencia, Tarea) se crean automáticamente' },
          { en: 'Category management page with color picker', 'en-GB': 'Category management page with colour picker', es: 'Página de gestión de categorías con selector de colores' },
        ],
      },
      {
        title: { en: 'Email Configuration', es: 'Configuración de Email' },
        features: [
          { en: 'From Name and From Email fields — control how your emails appear to recipients', es: 'Campos Nombre y Email del Remitente — controla cómo se muestran tus emails a los destinatarios' },
          { en: 'Auto-detect mail server via DNS (SRV records, MX, common hostnames)', es: 'Auto-detección del servidor de correo vía DNS (registros SRV, MX, hostnames comunes)' },
          { en: 'Email settings reorganized into clear sections: Identity, Authentication, Server', 'en-GB': 'Email settings reorganised into clear sections: Identity, Authentication, Server', es: 'Configuración de email reorganizada en secciones claras: Identidad, Autenticación, Servidor' },
          { en: 'All email forms now open in a side panel for a cleaner experience', es: 'Todos los formularios de email ahora se abren en un panel lateral para una experiencia más limpia' },
        ],
      },
      {
        title: { en: 'Onboarding & Invitations', es: 'Onboarding e Invitaciones' },
        features: [
          { en: 'Invited users go directly to the dashboard — no email verification needed', es: 'Los usuarios invitados van directo al dashboard — sin verificación de email' },
          { en: '"Sign in" link on signup page preserves invitation context', es: 'El enlace "Iniciar sesión" en la página de registro preserva el contexto de la invitación' },
        ],
      },
    ],
  },
  {
    version: '1.16.0',
    date: '2026-08-24',
    categories: [
      {
        title: { en: 'Organizations', 'en-GB': 'Organisations', es: 'Organizaciones' },
        features: [
          { en: 'Create and manage organizations — group related contacts under one company', 'en-GB': 'Create and manage organisations — group related contacts under one company', es: 'Crea y gestiona organizaciones — agrupa contactos relacionados bajo una empresa' },
          { en: 'Add and remove members from organizations', 'en-GB': 'Add and remove members from organisations', es: 'Agrega y elimina miembros de organizaciones' },
          { en: 'Notes field to keep context about each organization', 'en-GB': 'Notes field to keep context about each organisation', es: 'Campo de notas para mantener contexto sobre cada organización' },
          { en: 'Auto-enroll contacts by email domain — new contacts are matched to their organization automatically', 'en-GB': 'Auto-enroll contacts by email domain — new contacts are matched to their organisation automatically', es: 'Inscripción automática por dominio de email — los nuevos contactos se asocian a su organización automáticamente' },
        ],
      },
      {
        title: { en: 'Departments', es: 'Departamentos' },
        features: [
          { en: 'Create departments to organize your team — assign agents and route tickets by area', 'en-GB': 'Create departments to organise your team — assign agents and route tickets by area', es: 'Crea departamentos para organizar tu equipo — asigna agentes y dirige tickets por área' },
          { en: 'Filter tickets by department in list and board view', es: 'Filtra tickets por departamento en la lista y el tablero' },
          { en: 'Department tabs for quick switching between team areas', es: 'Pestañas de departamento para cambiar rápidamente entre áreas del equipo' },
          { en: 'Assign tickets to a department from the ticket detail view', es: 'Asigna tickets a un departamento desde la vista de detalle del ticket' },
        ],
      },
      {
        title: { en: 'Rich Text Editor', es: 'Editor de Texto Enriquecido' },
        features: [
          { en: 'Format comments with bold, italic, strikethrough, code, and lists', es: 'Formatea comentarios con negrita, cursiva, tachado, código y listas' },
          { en: 'Format ticket descriptions with the same rich text editor', es: 'Formatea descripciones de tickets con el mismo editor de texto enriquecido' },
          { en: '@mentions and canned responses (/slash) work inside the rich text editor', es: 'Las @menciones y respuestas predefinidas (/slash) funcionan dentro del editor' },
          { en: 'Contextual hints appear when using lists or code blocks', es: 'Sugerencias contextuales aparecen al usar listas o bloques de código' },
        ],
      },
      {
        title: { en: 'Custom Domains', es: 'Dominios Personalizados' },
        features: [
          { en: 'Connect your own domain to any workspace — your customers see your brand, not ours', es: 'Conecta tu propio dominio a cualquier workspace — tus clientes ven tu marca, no la nuestra' },
          { en: 'DNS verification with CNAME or A record support', es: 'Verificación DNS con soporte para registros CNAME o A' },
          { en: 'Automatic CORS configuration for verified domains', es: 'Configuración CORS automática para dominios verificados' },
          { en: 'Portal accessible at your custom domain root', es: 'Portal accesible desde la raíz de tu dominio personalizado' },
          { en: 'Multi-workspace support on a single custom domain', es: 'Soporte multi-workspace en un solo dominio personalizado' },
        ],
      },
      {
        title: { en: 'System & Workspace Branding', es: 'Marca del Sistema y Workspace' },
        features: [
          { en: 'Upload a logo and customize app name at the system level', 'en-GB': 'Upload a logo and customise app name at the system level', es: 'Sube un logo y personaliza el nombre de la app a nivel de sistema' },
          { en: 'Each workspace can override branding with its own logo, name, and subtitle', es: 'Cada workspace puede personalizar su marca con su propio logo, nombre y subtítulo' },
          { en: 'Branding applies across dashboard, login, and portal', es: 'La marca se aplica en el dashboard, login y portal' },
        ],
      },
      {
        title: { en: 'Ticket Improvements', es: 'Mejoras en Tickets' },
        features: [
          { en: 'Create tickets on behalf of a contact — search by email, auto-creates the contact if new', es: 'Crea tickets en nombre de un contacto — busca por email, crea el contacto automáticamente si es nuevo' },
          { en: '"Reported by" and "Registered by" shown separately in ticket detail', es: '"Reportado por" y "Registrado por" mostrados por separado en el detalle del ticket' },
          { en: 'Send & Resolve — reply and close a ticket in one click', es: 'Enviar y Resolver — responde y cierra un ticket en un click' },
          { en: 'Ticket source badge shows where the ticket came from (UI, email, portal, or API)', es: 'Insignia de origen del ticket muestra de dónde vino (UI, email, portal o API)' },
          { en: 'Original email date preserved and shown when tickets come from email import', es: 'Fecha original del email preservada y visible cuando los tickets vienen de importación de email' },
          { en: 'Sequential ticket search matches partial numbers', es: 'La búsqueda de tickets por número acepta coincidencias parciales' },
        ],
      },
      {
        title: { en: 'Email Rules', es: 'Reglas de Email' },
        features: [
          { en: 'Create rules to filter inbound emails — skip, assign, or route based on sender, subject, or domain', es: 'Crea reglas para filtrar emails entrantes — omitir, asignar o dirigir según remitente, asunto o dominio' },
          { en: 'Rules are evaluated before creating tickets from email', es: 'Las reglas se evalúan antes de crear tickets desde email' },
          { en: 'Drag to reorder rules by priority', es: 'Arrastra para reordenar reglas por prioridad' },
        ],
      },
      {
        title: { en: 'Portal Improvements', es: 'Mejoras del Portal' },
        features: [
          { en: 'Department selector in the portal ticket submission form', es: 'Selector de departamento en el formulario de envío de tickets del portal' },
          { en: 'Portal language toggle', es: 'Selector de idioma en el portal' },
        ],
      },
      {
        title: { en: 'Members & Contacts', es: 'Miembros y Contactos' },
        features: [
          { en: 'Separate tabs for team members and contacts', es: 'Pestañas separadas para miembros del equipo y contactos' },
          { en: 'Contact origin badge — see who was auto-created from email', es: 'Insignia de origen del contacto — ve quién fue creado automáticamente desde email' },
          { en: 'Promote contacts to team members with one click', es: 'Promueve contactos a miembros del equipo con un click' },
        ],
      },
      {
        title: { en: 'Workspace Setup Wizard', es: 'Asistente de Configuración del Workspace' },
        features: [
          { en: 'Multi-step workspace creation with guided setup', es: 'Creación de workspace en múltiples pasos con configuración guiada' },
        ],
      },
      {
        title: { en: 'Filesystem Storage', es: 'Almacenamiento en Disco' },
        features: [
          { en: 'Store files on disk instead of S3 — no cloud storage required for selfhosted deployments', es: 'Almacena archivos en disco en vez de S3 — sin necesidad de almacenamiento en la nube para instalaciones selfhosted' },
        ],
      },
      {
        title: { en: 'Install Script', es: 'Script de Instalación' },
        features: [
          { en: 'Interactive installer asks to install prerequisites (Node.js, PostgreSQL, nginx)', es: 'Instalador interactivo que ofrece instalar prerrequisitos (Node.js, PostgreSQL, nginx)' },
          { en: 'Automatic database creation and password setup', es: 'Creación automática de base de datos y configuración de contraseña' },
          { en: 'Step-by-step progress indicator', es: 'Indicador de progreso paso a paso' },
        ],
      },
      {
        title: { en: 'Improvements', es: 'Mejoras' },
        features: [
          { en: 'User avatar dropdown menu in navbar', es: 'Menú desplegable con avatar de usuario en la barra de navegación' },
          { en: 'Report date perspective toggle — view stats by import date or original email date', es: 'Selector de perspectiva de fecha en reportes — ve estadísticas por fecha de importación o fecha original del email' },
          { en: 'Date range preset "All" to see complete history', es: 'Preselección "Todo" en rango de fechas para ver el historial completo' },
          { en: 'Ticket detail layout reordered — comments before attachments', es: 'Diseño del detalle de ticket reordenado — comentarios antes que adjuntos' },
          { en: 'Details and Activity in separate tabs', es: 'Detalles y Actividad en pestañas separadas' },
        ],
      },
    ],
  },
  {
    version: '1.15.0',
    date: '2026-08-04',
    categories: [
      {
        title: { en: 'Universal System Logs', es: 'Registros Universales del Sistema' },
        features: [
          { en: 'Full activity logging across the platform — track every action performed by users and the system', es: 'Registro completo de actividad en toda la plataforma — rastrea cada acción realizada por usuarios y el sistema' },
          { en: 'Filter logs by category, level, source, and date range', es: 'Filtra registros por categoría, nivel, fuente y rango de fechas' },
          { en: 'Dedicated logs view for system administrators', es: 'Vista dedicada de registros para administradores del sistema' },
        ],
      },
      {
        title: { en: 'Platform Mailbox', es: 'Buzón de Plataforma' },
        features: [
          { en: 'Configure a single IMAP mailbox in Admin Settings to receive emails across all workspaces', es: 'Configura un único buzón IMAP en Configuración de Admin para recibir emails en todos los workspaces' },
          { en: 'Emails are automatically routed to the correct workspace based on address', es: 'Los emails se enrutan automáticamente al workspace correcto según la dirección' },
        ],
      },
      {
        title: { en: 'Mailbox Address Filtering', es: 'Filtrado de Direcciones del Buzón' },
        features: [
          { en: 'Choose which emails to process: only the mailbox address, specific aliases, or all emails (catch-all)', es: 'Elige qué emails procesar: solo la dirección del buzón, alias específicos, o todos los emails (catch-all)' },
        ],
      },
      {
        title: { en: 'Email Encryption Options', es: 'Opciones de Cifrado de Email' },
        features: [
          { en: 'Configure TLS, TLS with self-signed certificates, or no encryption for IMAP connections', es: 'Configura TLS, TLS con certificados autofirmados, o sin cifrado para conexiones IMAP' },
        ],
      },
      {
        title: { en: 'Auto-Reply Control', es: 'Control de Respuesta Automática' },
        features: [
          { en: 'Toggle automatic confirmation emails when tickets are created from inbound email, per mailbox', es: 'Activa o desactiva los emails de confirmación automática cuando se crean tickets desde email entrante, por buzón' },
        ],
      },
      {
        title: { en: 'Date Format & Timezone', es: 'Formato de Fecha y Zona Horaria' },
        features: [
          { en: 'Choose your preferred date format (DD/MM/YYYY, MM/DD/YYYY, YYYY-MM-DD) in user preferences', es: 'Elige tu formato de fecha preferido (DD/MM/YYYY, MM/DD/YYYY, YYYY-MM-DD) en preferencias de usuario' },
          { en: 'Set your timezone so dates and times are displayed in your local time', es: 'Configura tu zona horaria para que las fechas y horas se muestren en tu hora local' },
        ],
      },
      {
        title: { en: 'Improvements', es: 'Mejoras' },
        features: [
          { en: 'Resend pending workspace invitations with one click', es: 'Reenvía invitaciones pendientes del workspace con un click' },
          { en: 'Upgraded to PostgreSQL 18 for improved performance', es: 'Actualización a PostgreSQL 18 para mejor rendimiento' },
        ],
      },
    ],
  },
  {
    version: '1.14.0',
    date: '2026-07-31',
    categories: [
      {
        title: { en: 'System Email Configuration', es: 'Configuración de Correo del Sistema' },
        features: [
          { en: 'Configure SMTP settings from the Admin UI — no more editing environment variables', es: 'Configura SMTP desde la UI de administración — sin editar variables de entorno' },
          { en: 'System email is used for password reset, email verification, and workspace notifications', es: 'El correo del sistema se usa para recuperación de contraseña, verificación y notificaciones del workspace' },
        ],
      },
      {
        title: { en: 'Invitations & Signup', es: 'Invitaciones y Registro' },
        features: [
          { en: 'Invite team members by email — invitations now use the workspace custom sender when configured', es: 'Invita miembros por correo — las invitaciones ahora usan el sender personalizado del workspace cuando está configurado' },
          { en: 'Copy invitation link directly from the pending invitations list', es: 'Copia el enlace de invitación directamente desde la lista de invitaciones pendientes' },
          { en: 'New users can sign up via invitation link and are automatically added to the workspace', es: 'Nuevos usuarios pueden registrarse via enlace de invitación y se agregan automáticamente al workspace' },
          { en: 'Clear warning when no email service is configured — with link to settings', es: 'Aviso claro cuando no hay servicio de correo configurado — con enlace a la configuración' },
        ],
      },
      {
        title: { en: 'Mailbox Controls', es: 'Controles de Buzón' },
        features: [
          { en: 'Import all emails from a mailbox — process your entire inbox backlog with one click', es: 'Importa todos los emails de un buzón — procesa todo tu inbox acumulado con un click' },
          { en: 'Poll Now — trigger an immediate check for new emails without waiting for the next interval', es: 'Consultar Ahora — lanza una verificación inmediata de nuevos emails sin esperar al próximo intervalo' },
          { en: 'Pause and Resume polling — stop email processing temporarily and restart when ready', es: 'Pausar y Reanudar polling — detén el procesamiento de emails temporalmente y reinicia cuando estés listo' },
          { en: 'Live countdown showing last poll time, duration, and next poll — auto-refreshes every 5 seconds', es: 'Contador en vivo mostrando último poll, duración y próximo poll — se actualiza cada 5 segundos' },
          { en: 'All emails in the mailbox are now processed regardless of the To: address', es: 'Todos los emails del buzón se procesan ahora sin importar la dirección To:' },
        ],
      },
      {
        title: { en: 'Multi-Frontend Support', es: 'Soporte Multi-Frontend' },
        features: [
          { en: 'Email links (password reset, invitations) now point to the correct frontend when multiple domains are configured', es: 'Los enlaces en correos (recuperación, invitaciones) ahora apuntan al frontend correcto cuando hay múltiples dominios configurados' },
        ],
      },
    ],
  },
  {
    version: '1.13.0',
    date: '2026-07-23',
    categories: [
      {
        title: { en: 'AI Writing Assistant', es: 'Asistente de Escritura IA' },
        features: [
          { en: 'Improve ticket descriptions with AI — rewrite for clarity in one click', es: 'Mejora descripciones de tickets con IA — reescribe con claridad en un click' },
          { en: 'Translate ticket descriptions between English and Spanish automatically', es: 'Traduce descripciones de tickets entre inglés y español automáticamente' },
          { en: 'AI remembers previous results — no need to reprocess the same description twice', es: 'La IA recuerda resultados anteriores — no necesitas reprocesar la misma descripción dos veces' },
        ],
      },
      {
        title: { en: 'Ticket Followers & Collaborators', es: 'Seguidores y Colaboradores de Tickets' },
        features: [
          { en: 'Follow tickets to stay updated — followers receive notifications on changes', es: 'Sigue tickets para mantenerte al día — los seguidores reciben notificaciones de cambios' },
          { en: '@mentioning someone in a comment automatically adds them as a follower', es: 'Mencionar a alguien con @ en un comentario lo agrega automáticamente como seguidor' },
          { en: 'Followers get read-only access to the ticket — see everything, no accidental edits', es: 'Los seguidores tienen acceso de solo lectura al ticket — ven todo sin ediciones accidentales' },
        ],
      },
      {
        title: { en: 'Ticket Pickup & Transfer', es: 'Tomar y Transferir Tickets' },
        features: [
          { en: 'Pick up open tickets from the shared pool — assigns the ticket to you instantly', es: 'Toma tickets abiertos del pool compartido — se te asigna el ticket al instante' },
          { en: 'Transfer tickets to another agent — the recipient must accept before the transfer completes', es: 'Transfiere tickets a otro agente — el destinatario debe aceptar antes de que se complete' },
          { en: 'Accept or reject transfer requests directly from the ticket detail view', es: 'Acepta o rechaza solicitudes de transferencia directamente desde la vista de detalle del ticket' },
          { en: 'Transfer requests expire automatically after 48 hours if not responded', es: 'Las solicitudes de transferencia expiran automáticamente después de 48 horas si no se responden' },
        ],
      },
      {
        title: { en: 'Smarter Notifications', es: 'Notificaciones Inteligentes' },
        features: [
          { en: 'Notifications now reach only people involved in the ticket — no more noise for the whole team', es: 'Las notificaciones ahora llegan solo a los involucrados en el ticket — sin más ruido para todo el equipo' },
          { en: 'Click any notification to jump directly to the ticket', es: 'Haz click en cualquier notificación para ir directamente al ticket' },
          { en: 'Notification type labels — instantly see if it\'s a new ticket, comment, status change, or transfer', es: 'Etiquetas de tipo en notificaciones — ve al instante si es un ticket nuevo, comentario, cambio de estado o transferencia' },
        ],
      },
      {
        title: { en: 'Data Migration', es: 'Migración de Datos' },
        features: [
          { en: 'Export all your workspace data — tickets, comments, tags, members, and more', es: 'Exporta todos los datos de tu workspace — tickets, comentarios, etiquetas, miembros y más' },
          { en: 'Import data from another workspace — upload an export file or paste a link', es: 'Importa datos desde otro workspace — sube un archivo de exportación o pega un enlace' },
          { en: 'Generate a shareable export link — valid for 24 hours, single use', es: 'Genera un enlace de exportación compartible — válido por 24 horas, un solo uso' },
          { en: 'Safe to re-import — duplicate tickets and tags are detected and skipped', es: 'Seguro para reimportar — los tickets y etiquetas duplicados se detectan y se omiten' },
        ],
      },
      {
        title: { en: 'Custom Email Sender', es: 'Remitente de Email Personalizado' },
        features: [
          { en: 'Send notifications from your own email address — your customers see your brand, not ours', es: 'Envía notificaciones desde tu propia dirección de email — tus clientes ven tu marca, no la nuestra' },
          { en: 'Just enter your email and password — SMTP settings are auto-detected for Gmail, Outlook, and more', es: 'Solo ingresa tu email y contraseña — la configuración SMTP se auto-detecta para Gmail, Outlook y más' },
          { en: 'Advanced settings available for self-hosted mail servers', es: 'Configuración avanzada disponible para servidores de correo propios' },
          { en: 'Test your connection before saving to make sure everything works', es: 'Prueba tu conexión antes de guardar para asegurarte de que todo funciona' },
        ],
      },
      {
        title: { en: 'Improvements', es: 'Mejoras' },
        features: [
          { en: 'All dropdown selectors now support type-to-search when there are more than 5 options', es: 'Todos los selectores desplegables ahora permiten buscar escribiendo cuando hay más de 5 opciones' },
          { en: 'Comment timestamps — see the date and time of each comment', es: 'Fecha y hora en comentarios — ve cuándo se publicó cada comentario' },
        ],
      },
    ],
  },
  {
    version: '1.12.0',
    date: '2026-07-07',
    categories: [
      {
        title: { en: 'Integrate with Your Product', es: 'Integra con tu Producto' },
        features: [
          { en: 'Connect your app to Open Helpdesk with one API call, your users access support without a separate login', es: 'Conecta tu app a Open Helpdesk con una llamada API, tus usuarios acceden al soporte sin un login separado' },
          { en: 'Choose which API keys can create user sessions with the new "Token Exchange" permission', es: 'Elige qué API keys pueden crear sesiones de usuario con el nuevo permiso "Token Exchange"' },
        ],
      },
      {
        title: { en: 'Improvements', es: 'Mejoras' },
        features: [
          { en: 'Dragging tickets on the board is now smooth, no more page jumps', es: 'Arrastrar tickets en el tablero ahora es fluido, sin saltos de página' },
        ],
      },
    ],
  },
  {
    version: '1.11.0',
    date: '2026-06-04',
    categories: [
      {
        title: { en: 'Public API & Webhooks', es: 'API Pública y Webhooks' },
        features: [
          { en: 'REST API for tickets, comments, and members — integrate Open Helpdesk with any tool', es: 'API REST para tickets, comentarios y miembros — integra Open Helpdesk con cualquier herramienta' },
          { en: 'API keys with custom scopes — control exactly what each key can do', es: 'API keys con scopes personalizados — controla exactamente qué puede hacer cada key' },
          { en: 'Key expiration — set 30, 60, 90 days, 1 year, or no expiration', es: 'Expiración de keys — configura 30, 60, 90 días, 1 año o sin expiración' },
          { en: 'Webhooks — receive HTTP notifications when tickets or comments are created or updated', es: 'Webhooks — recibe notificaciones HTTP cuando se crean o actualizan tickets o comentarios' },
          { en: 'Webhook signatures — verify authenticity with HMAC-SHA256', es: 'Firmas de webhooks — verifica autenticidad con HMAC-SHA256' },
        ],
      },
      {
        title: { en: 'Personal Stats Dashboard', es: 'Dashboard de Estadísticas Personal' },
        features: [
          { en: 'My Stats page — see your personal performance metrics at a glance', es: 'Página Mis Estadísticas — ve tus métricas de rendimiento personal de un vistazo' },
          { en: 'Agents see tickets resolved, response times, CSAT score, and resolution trends', es: 'Los agentes ven tickets resueltos, tiempos de respuesta, CSAT y tendencia de resoluciones' },
          { en: 'Users see tickets created, resolution status, and how fast they get served', es: 'Los usuarios ven tickets creados, estado de resolución y qué tan rápido los atienden' },
          { en: 'Admins and supervisors can view any team member\'s stats from the members page', es: 'Admins y supervisores pueden ver las estadísticas de cualquier miembro del equipo' },
        ],
      },
      {
        title: { en: 'Bulk Member Import', es: 'Importación Masiva de Miembros' },
        features: [
          { en: 'Import members from a CSV file — upload, preview, edit inline, and confirm', es: 'Importa miembros desde un archivo CSV — sube, previsualiza, edita en línea y confirma' },
          { en: 'Welcome emails with password setup link sent to new users automatically', es: 'Emails de bienvenida con enlace para crear contraseña enviados automáticamente' },
          { en: 'Option to skip email verification for imported users', es: 'Opción de omitir la verificación de email para usuarios importados' },
        ],
      },
      {
        title: { en: 'Permissions & Visibility', es: 'Permisos y Visibilidad' },
        features: [
          { en: 'Sidebar items now show only what your role can access — cleaner navigation', es: 'Los elementos del sidebar ahora muestran solo lo que tu rol puede acceder — navegación más limpia' },
          { en: 'Agents can view members but cannot invite or manage — read-only access', es: 'Los agentes pueden ver miembros pero no invitar ni gestionar — acceso de solo lectura' },
        ],
      },
      {
        title: { en: 'Sign in with Google & Microsoft', es: 'Iniciar sesión con Google y Microsoft' },
        features: [
          { en: 'Sign in or sign up with your Google or Microsoft account — one click, no password needed', es: 'Inicia sesión o regístrate con tu cuenta de Google o Microsoft — un click, sin contraseña' },
          { en: 'New OAuth users are guided through onboarding automatically', es: 'Los nuevos usuarios OAuth son guiados por el onboarding automáticamente' },
        ],
      },
      {
        title: { en: 'Customer Portal', es: 'Portal de Cliente' },
        features: [
          { en: 'Public ticket submission form — your customers can create tickets without logging in', es: 'Formulario público de tickets — tus clientes pueden crear tickets sin iniciar sesión' },
          { en: 'Custom fields shown in the portal — required fields are validated before submission', es: 'Campos personalizados en el portal — los campos requeridos se validan antes de enviar' },
          { en: 'File attachments supported in portal submissions', es: 'Adjuntos de archivos soportados en envíos del portal' },
          { en: 'Portal respects your workspace branding and color palette', 'en-GB': 'Portal respects your workspace branding and colour palette', es: 'El portal respeta el branding y paleta de colores de tu workspace' },
          { en: 'Track your ticket via magic link — no login needed, link sent by email', es: 'Sigue tu ticket con un enlace mágico — sin login, enlace enviado por email' },
          { en: 'Add comments and view agent replies from the tracking page', es: 'Agrega comentarios y ve las respuestas del agente desde la página de seguimiento' },
          { en: 'View attachments with full-screen image viewer and video player', es: 'Ve adjuntos con visor de imágenes a pantalla completa y reproductor de video' },
          { en: 'Embeddable widget — add a support button to any website with a single script tag', es: 'Widget embebible — agrega un botón de soporte a cualquier sitio web con una sola línea de código' },
        ],
      },
      {
        title: { en: 'SLA Tracking', es: 'Seguimiento de SLA' },
        features: [
          { en: 'Set response and resolution time targets per priority — define your SLA policy per workspace', es: 'Define tiempos objetivo de respuesta y resolución por prioridad — configura tu política SLA por workspace' },
          { en: 'Automatic breach detection — tickets exceeding SLA targets are flagged in real time', es: 'Detección automática de incumplimientos — los tickets que exceden los objetivos SLA se marcan en tiempo real' },
          { en: 'First response time tracked per ticket — see how fast your team responds', es: 'Tiempo de primera respuesta por ticket — ve qué tan rápido responde tu equipo' },
          { en: 'SLA compliance percentage shown in reports dashboard', es: 'Porcentaje de cumplimiento SLA en el panel de reportes' },
          { en: 'SLA status visible in ticket detail — met, breached, or time remaining', es: 'Estado SLA visible en el detalle del ticket — cumplido, incumplido o tiempo restante' },
        ],
      },
      {
        title: { en: 'Search & Real-Time', es: 'Búsqueda y Tiempo Real' },
        features: [
          { en: 'Search tickets by name, description, or ticket number — results update as you type', es: 'Busca tickets por nombre, descripción o número de ticket — los resultados se actualizan mientras escribes' },
          { en: 'Real-time updates — new tickets, status changes, and comments appear instantly without refreshing', es: 'Actualizaciones en tiempo real — nuevos tickets, cambios de estado y comentarios aparecen al instante sin recargar' },
          { en: 'Ticket ID column in the table and visible in ticket detail view', es: 'Columna de ID de ticket en la tabla y visible en la vista de detalle' },
        ],
      },
      {
        title: { en: 'Attachments', es: 'Adjuntos' },
        features: [
          { en: 'Files are uploaded before creating the ticket — if something fails, no orphan tickets are created', es: 'Los archivos se suben antes de crear el ticket — si algo falla, no se crean tickets huérfanos' },
          { en: 'Upload progress shown per file — retry failed uploads with one click', es: 'Progreso de subida por archivo — reintenta subidas fallidas con un click' },
        ],
      },
      {
        title: { en: 'Security & Reliability', es: 'Seguridad y Fiabilidad' },
        features: [
          { en: 'Deactivated users can no longer log in — accounts are blocked immediately', es: 'Los usuarios desactivados ya no pueden iniciar sesión — las cuentas se bloquean inmediatamente' },
          { en: 'Ticket numbers are now guaranteed unique even under heavy load', es: 'Los números de ticket ahora están garantizados como únicos incluso bajo carga alta' },
          { en: 'Clear error message when file storage is temporarily unavailable', es: 'Mensaje de error claro cuando el almacenamiento de archivos no está disponible temporalmente' },
          { en: 'Dates displayed in your browser\'s language instead of always English', es: 'Fechas mostradas en el idioma de tu navegador en vez de siempre en inglés' },
          { en: 'Dashboard and admin pages are now protected — unauthorized users are redirected to login', 'en-GB': 'Dashboard and admin pages are now protected — unauthorised users are redirected to login', es: 'Las páginas de dashboard y administración ahora están protegidas — usuarios no autorizados son redirigidos al login' },
        ],
      },
    ],
  },
  {
    version: '1.10.0',
    date: '2026-05-31',
    categories: [
      {
        title: { en: 'Email Mailbox Management', es: 'Gestión de Buzones de Email' },
        features: [
          { en: 'Connect any IMAP mailbox to receive tickets — works with Gmail, Outlook, or any email provider', es: 'Conecta cualquier buzón IMAP para recibir tickets — funciona con Gmail, Outlook o cualquier proveedor de email' },
          { en: 'Multiple mailboxes per workspace — route different email addresses to the same workspace', es: 'Múltiples buzones por workspace — dirige diferentes direcciones de email al mismo workspace' },
          { en: 'Test connection before saving — verify IMAP credentials and browse available folders', es: 'Prueba la conexión antes de guardar — verifica credenciales IMAP y explora las carpetas disponibles' },
          { en: 'Live sync status — see when each mailbox last synced and catch errors instantly', es: 'Estado de sincronización en vivo — ve cuándo se sincronizó cada buzón por última vez y detecta errores al instante' },
        ],
      },
      {
        title: { en: 'Workspace Settings', es: 'Configuración del Workspace' },
        features: [
          { en: 'Redesigned workspace settings — color palette moved to sidebar, cleaner layout', 'en-GB': 'Redesigned workspace settings — colour palette moved to sidebar, cleaner layout', es: 'Configuración del workspace rediseñada — paleta de colores movida al sidebar, diseño más limpio' },
        ],
      },
    ],
  },
  {
    version: '1.9.0',
    date: '2026-05-25',
    categories: [
      {
        title: { en: 'Email-to-Ticket', es: 'Email a Ticket' },
        features: [
          { en: 'Your customers can create tickets by sending an email — no login needed', es: 'Tus clientes pueden crear tickets enviando un email — sin necesidad de iniciar sesión' },
          { en: 'Email replies are added as comments to the original ticket automatically', es: 'Las respuestas por email se agregan como comentarios al ticket original automáticamente' },
          { en: 'All emails about a ticket are threaded in one conversation', es: 'Todos los emails sobre un ticket se agrupan en una conversación' },
          { en: 'Support email address visible in workspace settings — ready to share with your customers', es: 'Dirección de email de soporte visible en la configuración del workspace — lista para compartir con tus clientes' },
        ],
      },
    ],
  },
  {
    version: '1.8.0',
    date: '2026-05-18',
    categories: [
      {
        title: { en: 'Ticket Workflow', es: 'Flujo de Tickets' },
        features: [
          { en: 'New "Open" status — tickets start unassigned in a shared pool for agents to pick up', es: 'Nuevo estado "Abierto" — los tickets comienzan sin asignar en un pool compartido para que los agentes los tomen' },
          { en: 'Auto-assign on pickup — moving a ticket from Open assigns it to you automatically', es: 'Asignación automática al tomar — mover un ticket de Abierto te lo asigna automáticamente' },
          { en: 'Sequential ticket numbers — reference tickets as #1, #2, #3 instead of long IDs', es: 'Números de ticket secuenciales — referencia tickets como #1, #2, #3 en vez de IDs largos' },
        ],
      },
      {
        title: { en: 'Roles & Visibility', es: 'Roles y Visibilidad' },
        features: [
          { en: 'Supervisor role — can assign tickets, see all tickets, and access audit log', es: 'Rol Supervisor — puede asignar tickets, ver todos los tickets y acceder al registro de auditoría' },
          { en: 'Agents now see only their assigned tickets and the open pool', es: 'Los agentes ahora solo ven sus tickets asignados y el pool de abiertos' },
          { en: 'Compact board cards — priority shown by colored border, more tickets visible at once', 'en-GB': 'Compact board cards — priority shown by coloured border, more tickets visible at once', es: 'Tarjetas compactas en el tablero — prioridad indicada por borde de color, más tickets visibles a la vez' },
        ],
      },
      {
        title: { en: 'Reports Redesign', es: 'Rediseño de Reportes' },
        features: [
          { en: 'Refreshed dashboard with donut charts, area charts, and a unified color palette', 'en-GB': 'Refreshed dashboard with donut charts, area charts, and a unified colour palette', es: 'Dashboard renovado con gráficas de dona, gráficas de área y una paleta de colores unificada' },
          { en: 'Overview cards with colored indicators and larger metrics at a glance', 'en-GB': 'Overview cards with coloured indicators and larger metrics at a glance', es: 'Tarjetas de resumen con indicadores de color y métricas más grandes de un vistazo' },
          { en: 'Cleaner chart axes, rounded bars, and subtle gradients', es: 'Ejes de gráficas más limpios, barras redondeadas y gradientes sutiles' },
        ],
      },
    ],
  },
  {
    version: '1.7.0',
    date: '2026-05-16',
    categories: [
      {
        title: { en: 'Ticket Management', es: 'Gestión de Tickets' },
        features: [
          { en: 'Bulk actions — select multiple tickets and change status or delete in one click', es: 'Acciones masivas — selecciona varios tickets y cambia su estado o elimínalos en un click' },
          { en: 'Edit mode with save button — make changes and review before saving', es: 'Modo de edición con botón guardar — haz cambios y revísalos antes de guardar' },
          { en: 'Password visibility toggle on login, signup, and reset password', es: 'Botón para ver contraseña en login, registro y restablecimiento de contraseña' },
        ],
      },
      {
        title: { en: 'Ticket Board', es: 'Tablero de Tickets' },
        features: [
          { en: 'Kanban board view — see tickets organized by status in columns', 'en-GB': 'Kanban board view — see tickets organised by status in columns', es: 'Vista de tablero Kanban — ve los tickets organizados por estado en columnas' },
          { en: 'Drag and drop tickets between columns to change status instantly', es: 'Arrastra y suelta tickets entre columnas para cambiar el estado al instante' },
          { en: 'Custom ticket ordering per column — saved for each user', es: 'Orden personalizado de tickets por columna — guardado para cada usuario' },
          { en: 'Auto-refresh every 30 seconds — no need to reload the page', es: 'Actualización automática cada 30 segundos — sin necesidad de recargar la página' },
          { en: 'Priority-colored cards — identify urgent tickets at a glance', 'en-GB': 'Priority-coloured cards — identify urgent tickets at a glance', es: 'Tarjetas coloreadas por prioridad — identifica tickets urgentes de un vistazo' },
        ],
      },
    ],
  },
  {
    version: '1.6.0',
    date: '2026-05-09',
    categories: [
      {
        title: { en: 'Reports Dashboard', es: 'Panel de Reportes' },
        features: [
          { en: 'Reports page with key metrics — open tickets, resolved count, resolution time, first response time', es: 'Página de reportes con métricas clave — tickets abiertos, resueltos, tiempo de resolución, primera respuesta' },
          { en: 'Tickets over time chart — see creation and resolution trends', es: 'Gráfica de tickets en el tiempo — ve tendencias de creación y resolución' },
          { en: 'Breakdown by status, priority, and category with visual charts', es: 'Desglose por estado, prioridad y categoría con gráficas visuales' },
          { en: 'Top agents ranking — who resolved the most tickets', es: 'Ranking de mejores agentes — quién resolvió más tickets' },
          { en: 'Date range filter — view data for last 7, 30, or 90 days', es: 'Filtro por rango de fechas — ve datos de los últimos 7, 30 o 90 días' },
        ],
      },
      {
        title: { en: 'Ticket Lifecycle', es: 'Ciclo de Vida del Ticket' },
        features: [
          { en: 'New "Discarded" status replaces "Closed" — for spam, duplicates, and unanswered tickets', es: 'Nuevo estado "Descartado" reemplaza "Cerrado" — para spam, duplicados y tickets sin respuesta' },
          { en: 'Discard reason required when discarding — duplicate, spam, no response, or won\'t fix', es: 'Razón de descarte obligatoria al descartar — duplicado, spam, sin respuesta o no se corregirá' },
          { en: 'Three ticket tabs: Active, Resolved, and Discarded', es: 'Tres pestañas de tickets: Activos, Resueltos y Descartados' },
          { en: 'Resolved tickets track who resolved them — accurate agent performance metrics', es: 'Los tickets resueltos registran quién los resolvió — métricas de rendimiento precisas' },
          { en: 'Discarded tickets are excluded from resolution metrics and agent rankings', es: 'Los tickets descartados se excluyen de métricas de resolución y rankings de agentes' },
        ],
      },
      {
        title: { en: 'Customer Satisfaction', es: 'Satisfacción del Cliente' },
        features: [
          { en: 'Satisfaction survey sent automatically when a ticket is resolved', es: 'Encuesta de satisfacción enviada automáticamente al resolver un ticket' },
          { en: 'One-click rating from email — Good, Neutral, or Bad, no login required', es: 'Calificación con un click desde el email — Buena, Neutral o Mala, sin necesidad de iniciar sesión' },
          { en: 'CSAT score and breakdown displayed in the reports dashboard', es: 'Puntaje CSAT y desglose mostrados en el panel de reportes' },
          { en: 'Surveys are skipped when the resolver is also the ticket creator', es: 'Las encuestas se omiten cuando quien resuelve es también quien creó el ticket' },
        ],
      },
      {
        title: { en: 'Permissions', es: 'Permisos' },
        features: [
          { en: 'Users can no longer edit tickets after creation — updates happen through comments', es: 'Los usuarios ya no pueden editar tickets después de crearlos — las actualizaciones se hacen por comentarios' },
          { en: 'Canned responses reserved for agents and admins only', es: 'Respuestas predefinidas reservadas solo para agentes y administradores' },
        ],
      },
    ],
  },
  {
    version: '1.5.0',
    date: '2026-05-04',
    categories: [
      {
        title: { en: 'Canned Responses', es: 'Respuestas Predefinidas' },
        features: [
          { en: 'Canned responses — create reusable reply templates for your workspace', es: 'Respuestas predefinidas — crea plantillas de respuesta reutilizables para tu workspace' },
          { en: 'Quick insert with "/" while writing comments — type, select, done', es: 'Inserción rápida con "/" al escribir comentarios — escribe, selecciona, listo' },
          { en: 'Manage responses from a dedicated page (admins and agents)', es: 'Gestiona respuestas desde una página dedicada (admins y agentes)' },
        ],
      },
      {
        title: { en: 'Custom Fields', es: 'Campos Personalizados' },
        features: [
          { en: 'Define custom fields per workspace — text, number, select, multi-select, date, checkbox', es: 'Define campos personalizados por workspace — texto, número, selección, selección múltiple, fecha, casilla' },
          { en: 'Custom fields appear in ticket creation and detail views', es: 'Los campos personalizados aparecen en la creación y detalle de tickets' },
          { en: 'Required fields are validated before saving', es: 'Los campos obligatorios se validan antes de guardar' },
          { en: 'Manage field definitions from a dedicated admin page', es: 'Gestiona las definiciones de campos desde una página dedicada de admin' },
        ],
      },
      {
        title: { en: 'Reporter Experience', es: 'Experiencia del Reportero' },
        features: [
          { en: 'Users now see only their own tickets — cleaner, focused view', es: 'Los usuarios ahora solo ven sus propios tickets — vista limpia y enfocada' },
          { en: 'Sidebar shows only relevant sections based on your role', es: 'La barra lateral muestra solo secciones relevantes según tu rol' },
          { en: 'Attachment deletion restricted to files you uploaded', es: 'Eliminación de adjuntos restringida a archivos que tú subiste' },
          { en: 'Users cannot edit priority, category, or tags — only description and custom fields', es: 'Los usuarios no pueden editar prioridad, categoría ni etiquetas — solo descripción y campos personalizados' },
        ],
      },
      {
        title: { en: 'UI Improvements', es: 'Mejoras de Interfaz' },
        features: [
          { en: 'All destructive actions now show a confirmation dialog instead of browser default', es: 'Todas las acciones destructivas ahora muestran un diálogo de confirmación en vez del predeterminado del navegador' },
          { en: 'Canned responses and custom fields pages use standard table layout with action menus', es: 'Las páginas de respuestas predefinidas y campos personalizados usan el diseño de tabla estándar con menús de acción' },
          { en: 'Create and edit forms open in a side panel for consistency', es: 'Los formularios de crear y editar abren en un panel lateral para consistencia' },
        ],
      },
    ],
  },
  {
    version: '1.4.0',
    date: '2026-05-03',
    categories: [
      {
        title: { en: 'Audit Log', es: 'Registro de Auditoría' },
        features: [
          { en: 'Audit log page — see who did what and when across your workspace', es: 'Página de auditoría — ve quién hizo qué y cuándo en tu workspace' },
          { en: 'Filter by action, entity type, or user with paginated results', es: 'Filtra por acción, tipo de entidad o usuario con resultados paginados' },
          { en: 'Tracks tickets, comments, members, workspace settings, and user changes', es: 'Rastrea tickets, comentarios, miembros, configuración del workspace y cambios de usuario' },
          { en: 'Shows what changed before and after each action', es: 'Muestra qué cambió antes y después de cada acción' },
          { en: 'Visible only to workspace admins', es: 'Visible solo para administradores del workspace' },
        ],
      },
      {
        title: { en: 'Ticket Activity', es: 'Actividad del Ticket' },
        features: [
          { en: 'Activity timeline in ticket detail — see the full history of changes', es: 'Línea de tiempo en el detalle del ticket — ve el historial completo de cambios' },
          { en: 'Latest 5 entries shown by default, expand to see all', es: 'Últimas 5 entradas visibles por defecto, expande para ver todas' },
          { en: 'Updates automatically when the ticket is modified', es: 'Se actualiza automáticamente cuando el ticket es modificado' },
        ],
      },
      {
        title: { en: 'Invitations', es: 'Invitaciones' },
        features: [
          { en: 'Send multiple invitations at once in a single batch', es: 'Envía múltiples invitaciones a la vez en un solo lote' },
          { en: 'Prevents duplicate emails, already-invited users, and existing members before sending', es: 'Previene emails duplicados, usuarios ya invitados y miembros existentes antes de enviar' },
          { en: 'Agent seat validation — checks plan limits before inviting admins or agents', es: 'Validación de asientos de agente — verifica los límites del plan antes de invitar admins o agentes' },
        ],
      },
    ],
  },
  {
    version: '1.3.0',
    date: '2026-04-30',
    categories: [
      {
        title: { en: 'Workspace Branding', es: 'Marca del Workspace' },
        features: [
          { en: 'Color palette per workspace — all members see the chosen theme', 'en-GB': 'Colour palette per workspace — all members see the chosen theme', es: 'Paleta de colores por workspace — todos los miembros ven el tema elegido' },
          { en: '7 predefined palettes: green, blue, purple, orange, rose, teal, indigo', es: '7 paletas predefinidas: verde, azul, púrpura, naranja, rosa, turquesa, índigo' },
          { en: 'Custom color picker with HSV selector and live preview', 'en-GB': 'Custom colour picker with HSV selector and live preview', es: 'Selector de color personalizado con selector HSV y vista previa en vivo' },
          { en: 'Light and dark mode preview in custom color modal', 'en-GB': 'Light and dark mode preview in custom colour modal', es: 'Vista previa en modo claro y oscuro en el modal de color personalizado' },
          { en: 'Palette persists across workspace sections (settings, admin, etc.)', es: 'La paleta persiste en todas las secciones del workspace (ajustes, admin, etc.)' },
          { en: 'Adaptive primary color — adjusts contrast automatically for light and dark mode', 'en-GB': 'Adaptive primary colour — adjusts contrast automatically for light and dark mode', es: 'Color primario adaptativo — ajusta el contraste automáticamente para modo claro y oscuro' },
        ],
      },
      {
        title: { en: 'Workspace Settings', es: 'Configuración del Workspace' },
        features: [
          { en: 'Workspace settings page accessible to workspace admins (not just system admins)', es: 'Página de configuración del workspace accesible para admins del workspace (no solo admins del sistema)' },
        ],
      },
      {
        title: { en: 'Mobile Support', es: 'Soporte Móvil' },
        features: [
          { en: 'Mobile sidebar drawer with hamburger menu and backdrop overlay', es: 'Barra lateral móvil con menú hamburguesa y fondo oscuro' },
          { en: 'Horizontal scroll on all data tables for small screens', es: 'Scroll horizontal en todas las tablas de datos para pantallas pequeñas' },
          { en: 'Notification panel repositioned for mobile viewports', es: 'Panel de notificaciones reposicionado para pantallas móviles' },
          { en: 'Column drag disabled on mobile to prevent scroll conflicts', es: 'Arrastre de columnas desactivado en móvil para evitar conflictos con el scroll' },
        ],
      },
      {
        title: { en: 'UI Improvements', es: 'Mejoras de Interfaz' },
        features: [
          { en: 'Create user and create workspace forms now open in a side panel', es: 'Los formularios de crear usuario y workspace ahora abren en un panel lateral' },
          { en: 'Add multiple members at once from the members page', es: 'Agregar múltiples miembros a la vez desde la página de miembros' },
          { en: 'Smart app title: auto-splits name and subtitle in sidebar (e.g. "Open" + "Helpdesk")', es: 'Título inteligente: divide automáticamente nombre y subtítulo en la barra lateral (ej. "Open" + "Helpdesk")' },
          { en: 'Solid primary buttons replacing gradients for better consistency', es: 'Botones primarios sólidos reemplazando degradados para mejor consistencia' },
          { en: 'Auto-contrast text on primary backgrounds adapts to light custom palettes', es: 'Texto con contraste automático sobre fondos primarios se adapta a paletas custom claras' },
        ],
      },
    ],
  },
  {
    version: '1.2.0',
    date: '2026-04-28',
    categories: [
      {
        title: { en: 'Admin Panel', es: 'Panel de Administración' },
        features: [
          { en: 'Separate Users and Workspaces management pages', es: 'Páginas separadas de gestión de Usuarios y Espacios' },
          { en: 'Action menu on table rows for quick operations', es: 'Menú de acciones en filas de tabla para operaciones rápidas' },
          { en: 'Sortable columns on users and workspaces tables', es: 'Columnas ordenables en tablas de usuarios y espacios' },
          { en: 'Drag-and-drop column reordering on all tables', es: 'Reordenamiento de columnas arrastrando en todas las tablas' },
        ],
      },
      {
        title: { en: 'Workspaces', es: 'Espacios de Trabajo' },
        features: [
          { en: 'Any user can now create workspaces', es: 'Cualquier usuario puede crear espacios de trabajo' },
          { en: 'Dashboard landing page with workspace cards and role badges', es: 'Página de inicio con tarjetas de espacios e insignias de rol' },
        ],
      },
      {
        title: { en: 'Invitations', es: 'Invitaciones' },
        features: [
          { en: 'Invite users to workspaces by email with role selection', es: 'Invitar usuarios a espacios por correo con selección de rol' },
          { en: 'Send multiple invitations at once', es: 'Enviar múltiples invitaciones a la vez' },
          { en: 'Invited users can accept or reject from the invitation link', es: 'Los usuarios invitados pueden aceptar o rechazar desde el enlace' },
          { en: 'New users are auto-joined to the workspace after signup', es: 'Los usuarios nuevos se unen automáticamente al espacio tras registrarse' },
          { en: 'Dedicated invitations page with pending invitations table', es: 'Página dedicada de invitaciones con tabla de invitaciones pendientes' },
          { en: 'Admins and agents can send invitations', es: 'Administradores y agentes pueden enviar invitaciones' },
        ],
      },
      {
        title: { en: 'Sidebar', es: 'Barra Lateral' },
        features: [
          { en: 'Workspace switcher with quick selection dropdown', es: 'Selector de workspace con desplegable de selección rápida' },
          { en: 'Collapsible navigation sections', es: 'Secciones de navegación colapsables' },
          { en: 'Workspace context persists across all sections', es: 'El contexto del workspace se mantiene en todas las secciones' },
        ],
      },
    ],
  },
  {
    version: '1.0.0',
    date: '2026-04-21',
    categories: [
      {
        title: { en: 'Authentication & Account', es: 'Autenticación y Cuenta' },
        features: [
          { en: 'Email and password login with secure authentication', es: 'Inicio de sesión con email y contraseña con autenticación segura' },
          { en: 'Forgot password flow with email reset link (1-hour expiry)', es: 'Recuperación de contraseña con enlace por email (expira en 1 hora)' },
          { en: 'Change password from settings (requires current password)', es: 'Cambio de contraseña desde configuración (requiere contraseña actual)' },
          { en: 'Users created only by system admins (no public registration)', es: 'Usuarios creados solo por administradores del sistema (sin registro público)' },
        ],
      },
      {
        title: { en: 'User Management', es: 'Gestión de Usuarios' },
        features: [
          { en: 'Create users with name, email, and password (system admin only)', es: 'Crear usuarios con nombre, email y contraseña (solo admin del sistema)' },
          { en: 'Promote/demote users to system admin', es: 'Promover/degradar usuarios a administrador del sistema' },
          { en: 'List all users in admin panel', es: 'Listar todos los usuarios en panel de administración' },
          { en: 'Activate or deactivate user accounts', es: 'Activar o desactivar cuentas de usuario' },
          { en: 'Admin panel with user and workspace management tables', es: 'Panel de administración con tablas de gestión de usuarios y espacios' },
          { en: 'Confirmation modals for all admin actions (promote, demote, activate, deactivate)', es: 'Modales de confirmación para todas las acciones de administración (promover, degradar, activar, desactivar)' },
        ],
      },
      {
        title: { en: 'Workspaces', es: 'Espacios de Trabajo' },
        features: [
          { en: 'Create workspaces with name and description (system admin only)', es: 'Crear espacios de trabajo con nombre y descripción (solo admin del sistema)' },
          { en: 'Edit workspace in a side panel with two-column layout', es: 'Editar espacio en un panel lateral con diseño de dos columnas' },
          { en: 'Delete workspace with danger zone and irreversibility warning', es: 'Eliminar espacio con zona de peligro y advertencia de irreversibilidad' },
          { en: 'System admins see and access all workspaces', es: 'Los administradores del sistema ven y acceden a todos los espacios' },
          { en: 'Auto-assign creator as workspace admin', es: 'Asignación automática del creador como admin del espacio' },
          { en: 'Deleting a workspace removes all its tickets, members, and tags', es: 'Eliminar un espacio borra todos sus tickets, miembros y etiquetas' },
        ],
      },
      {
        title: { en: 'Members', es: 'Miembros' },
        features: [
          { en: 'Add members with role selection (admin, agent, user)', es: 'Agregar miembros con selección de rol (admin, agente, usuario)' },
          { en: 'Change member role with inline dropdown', es: 'Cambiar rol de miembro con selector en línea' },
          { en: 'Remove members from workspace', es: 'Eliminar miembros del espacio de trabajo' },
          { en: 'Last-admin protection: cannot remove or demote the sole admin', es: 'Protección de último admin: no se puede eliminar o degradar al único administrador' },
          { en: 'Role editing restricted: admins edit non-admins, system admins edit anyone', es: 'Edición de roles restringida: admins editan no-admins, system admins editan a cualquiera' },
        ],
      },
      {
        title: { en: 'Tickets', es: 'Tickets' },
        features: [
          { en: 'Create, edit, assign, change status, and delete tickets', es: 'Crear, editar, asignar, cambiar estado y eliminar tickets' },
          { en: 'Priorities: low, medium, high, critical', es: 'Prioridades: baja, media, alta, crítica' },
          { en: 'Categories: bug, issue, task', es: 'Categorías: error, incidencia, tarea' },
          { en: 'Statuses: pending, in-progress, resolved, closed', es: 'Estados: pendiente, en progreso, resuelto, cerrado' },
          { en: 'Filter by status, priority, tags, and assignee', es: 'Filtrar por estado, prioridad, etiquetas y asignado' },
          { en: 'Sort by name, category, priority, status, or date', es: 'Ordenar por nombre, categoría, prioridad, estado o fecha' },
          { en: 'Paginated list with active/closed tab split', es: 'Lista paginada con separación de pestañas activo/cerrado' },
          { en: 'Ticket detail and creation in a side panel', es: 'Detalle y creación de ticket en un panel lateral' },
          { en: 'Inline editing of title, description, priority, and category', es: 'Edición en línea de título, descripción, prioridad y categoría' },
          { en: 'Closed tickets require admin permission to edit', es: 'Los tickets cerrados requieren permiso de admin para editar' },
          { en: 'Confirmation prompt when closing a form with unsaved changes', es: 'Confirmación al cerrar un formulario con cambios sin guardar' },
        ],
      },
      {
        title: { en: 'Comments', es: 'Comentarios' },
        features: [
          { en: '@mention system with autocomplete dropdown', es: 'Sistema de @menciones con autocompletado desplegable' },
          { en: 'Keyboard navigation in mention dropdown (arrows, Enter, Escape)', es: 'Navegación por teclado en el desplegable de menciones (flechas, Enter, Escape)' },
          { en: 'Submit with Enter, newline with Shift+Enter', es: 'Enviar con Enter, nueva línea con Shift+Enter' },
          { en: 'Pasted text is automatically cleaned to plain text', es: 'El texto pegado se limpia automáticamente a texto plano' },
        ],
      },
      {
        title: { en: 'Attachments', es: 'Archivos Adjuntos' },
        features: [
          { en: 'Upload images and videos to tickets', es: 'Subir imágenes y videos a tickets' },
          { en: 'Drag-and-drop upload with visual overlay', es: 'Subida arrastrando y soltando con indicador visual' },
          { en: 'Thumbnail preview grid', es: 'Cuadrícula de miniaturas de vista previa' },
          { en: 'Lightbox viewer with zoom and pan for images', es: 'Visor en pantalla completa con zoom y desplazamiento para imágenes' },
          { en: 'Video playback with native controls', es: 'Reproducción de video con controles nativos' },
          { en: 'Delete attachment with confirmation', es: 'Eliminar adjunto con confirmación' },
          { en: 'Cloud storage for files (S3-compatible)', es: 'Almacenamiento en la nube para archivos (compatible con S3)' },
        ],
      },
      {
        title: { en: 'Tags', es: 'Etiquetas' },
        features: [
          { en: 'Create and delete tags with optional color', 'en-GB': 'Create and delete tags with optional colour', es: 'Crear y eliminar etiquetas con color opcional' },
          { en: 'Tag selector in ticket creation and detail', es: 'Selector de etiquetas en creación y detalle de ticket' },
          { en: 'Colored tag badges in ticket list', 'en-GB': 'Coloured tag badges in ticket list', es: 'Insignias de etiquetas con color en lista de tickets' },
          { en: 'Tag management restricted by permission (admin/agent)', es: 'Gestión de etiquetas restringida por permisos (admin/agente)' },
        ],
      },
      {
        title: { en: 'Permissions', es: 'Permisos' },
        features: [
          { en: 'Role-based access: admin, agent, user', es: 'Acceso basado en roles: admin, agente, usuario' },
          { en: '20+ permissions covering all features', es: '20+ permisos cubriendo todas las funcionalidades' },
          { en: 'System admins have full access to all workspaces', es: 'Los admins del sistema tienen acceso completo a todos los workspaces' },
          { en: 'Buttons and actions are shown or hidden based on your role', es: 'Botones y acciones se muestran u ocultan según tu rol' },
        ],
      },
      {
        title: { en: 'Notifications', es: 'Notificaciones' },
        features: [
          { en: 'In-app notifications with bell icon and unread indicator', es: 'Notificaciones in-app con icono de campana e indicador de no leídos' },
          { en: 'Email notifications for important events', es: 'Notificaciones por email para eventos importantes' },
          { en: 'Notifies on ticket creation, assignment, status change, and new comments', es: 'Notifica al crear tickets, asignar, cambiar estado y nuevos comentarios' },
          { en: 'Choose which notifications you receive by email or in-app', es: 'Elige qué notificaciones recibes por email o en la app' },
          { en: 'Notification preferences page with per-event toggles', es: 'Página de preferencias de notificaciones con controles por evento' },
          { en: 'Mark as read individually or all at once', es: 'Marcar como leído individualmente o todos a la vez' },
          { en: 'Navigate to related ticket on click', es: 'Navegar al ticket relacionado al hacer clic' },
          { en: 'Unread count updates automatically', es: 'El conteo de no leídos se actualiza automáticamente' },
        ],
      },
      {
        title: { en: 'Internationalization', 'en-GB': 'Internationalisation', es: 'Internacionalización' },
        features: [
          { en: 'Full UI translated: English and Spanish', es: 'UI completamente traducida: inglés y español' },
          { en: 'Language selector in user preferences', es: 'Selector de idioma en preferencias de usuario' },
          { en: 'Email templates translated (English and Spanish)', es: 'Plantillas de email traducidas (inglés y español)' },
          { en: 'All labels translated — priorities, statuses, categories, roles', es: 'Todas las etiquetas traducidas — prioridades, estados, categorías, roles' },
        ],
      },
      {
        title: { en: 'Themes', es: 'Temas' },
        features: [
          { en: '5 themes: System, Light, Light Border, Dark, Dark Deep', es: '5 temas: Sistema, Claro, Claro con Bordes, Oscuro, Oscuro Profundo' },
          { en: 'System theme auto-detects OS preference', es: 'Tema del sistema detecta automáticamente la preferencia del SO' },
          { en: 'Theme preference persisted per user', es: 'Preferencia de tema persistida por usuario' },
        ],
      },
      {
        title: { en: 'Settings', es: 'Configuración' },
        features: [
          { en: 'Modular settings with sidebar sub-navigation', es: 'Configuración modular con sub-navegación en barra lateral' },
          { en: 'Sidebar with expandable workspace list and workspace-level settings', es: 'Barra lateral con lista de espacios expandible y ajustes a nivel de espacio' },
          { en: 'Sections: Account, Security, Preferences, Notifications', es: 'Secciones: Cuenta, Seguridad, Preferencias, Notificaciones' },
          { en: 'Inline name editing with save on change', es: 'Edición de nombre en línea con guardado al cambiar' },
        ],
      },
    ],
  },
];
