import { CsatSurveyTemplate } from '../../../src/email/templates/csat-survey.template';
import { CustomDomainCheckTemplate } from '../../../src/email/templates/custom-domain-check.template';
import { EmailVerificationTemplate } from '../../../src/email/templates/email-verification.template';
import { importWelcomeEmail } from '../../../src/email/templates/import-welcome.template';
import { NewCommentTemplate } from '../../../src/email/templates/new-comment.template';
import { NoticeTemplate } from '../../../src/email/templates/notice.template';
import { PasswordResetTemplate } from '../../../src/email/templates/password-reset.template';
import { StatusChangedTemplate } from '../../../src/email/templates/status-changed.template';
import { TicketAssignedTemplate } from '../../../src/email/templates/ticket-assigned.template';
import { TicketConfirmationTemplate } from '../../../src/email/templates/ticket-confirmation.template';
import { TicketCreatedTemplate } from '../../../src/email/templates/ticket-created.template';
import { TicketReopenedTemplate } from '../../../src/email/templates/ticket-reopened.template';
import { TransferRequestTemplate } from '../../../src/email/templates/transfer-request.template';
import { invitationEmail } from '../../../src/email/templates/workspace-invitation.template';
import { WorkspaceLifecycleTemplate } from '../../../src/email/templates/workspace-lifecycle.template';
import { t } from '../../../src/email/templates/i18n';
import { htmlToText } from '../../../src/email-inbound/domain/email-reply-html-rules';

const WS = 'Acme Support';
const REF = 'TK-000042';
const TITLE = 'Printer on floor 3 is not printing';
const URL = 'https://help.acme.example/t/42';
const APP = t('email.header', 'en');

/** The lines a reader sees, in order (what a mail client quoting the email would quote). */
const lines = (html: string) => htmlToText(html).split('\n').map((l) => l.trim()).filter((l) => l !== '');

function ticketEmails(canReply: boolean): Record<string, string> {
  const lang = 'en';
  const base = { ticketName: TITLE, ticketNumber: REF, workspaceName: WS, lang };
  const reopened = new TicketReopenedTemplate();
  return {
    'new-comment': new NewCommentTemplate().html({ ...base, ticketUrl: URL, authorName: 'Carlos Ruiz', commentContent: '<p>Done</p>', canReply }),
    'status-changed': new StatusChangedTemplate().html({ ...base, ticketUrl: URL, oldStatus: 'open', newStatus: 'resolved', canReply }),
    'ticket-confirmation': new TicketConfirmationTemplate().html({ ...base, ticketUrl: URL, canReply }),
    'ticket-reopened (requester)': reopened.html({ ...base, ticketUrl: URL, reopenedBy: 'Jane Cooper', canReply }),
    'ticket-reopened (team)': reopened.html({ ...base, ticketUrl: URL, reopenedBy: 'Jane Cooper', team: { reason: 'issue-persists', note: 'Still jams', previousResolver: 'Carlos Ruiz' }, canReply }),
  };
}

function teamEmails(): Record<string, string> {
  const lang = 'en';
  const base = { ticketName: TITLE, ticketNumber: REF, ticketUrl: URL, workspaceName: WS, lang };
  const assigned = new TicketAssignedTemplate();
  const transfer = new TransferRequestTemplate();
  return {
    'ticket-created': new TicketCreatedTemplate().html({ ...base, reporterName: 'Jane Cooper', priority: 'high', category: 'Hardware' }),
    'ticket-moved': new TicketCreatedTemplate().html({ ...base, reporterName: 'Jane Cooper', priority: 'high', category: 'Hardware', movedToDepartment: 'Billing' }),
    'ticket-assigned': assigned.assignedHtml({ ...base, assigneeName: 'Carlos Ruiz' }),
    'ticket-unassigned': assigned.unassignedHtml(base),
    'transfer-request': transfer.createdHtml({ ...base, requesterName: 'Carlos Ruiz' }),
    'transfer-resolved': transfer.resolvedHtml({ ...base, resolution: 'rejected' }),
    'csat-survey': new CsatSurveyTemplate().html({ ticketName: TITLE, ticketNumber: REF, workspaceName: WS, surveyBaseUrl: 'https://api.example/csat/x', lang }),
  };
}

function workspaceEmails(): Record<string, string> {
  return {
    ...ticketEmails(true),
    ...teamEmails(),
    invitation: invitationEmail({ to: 'a@b.example', workspaceName: WS, inviterName: 'Carlos', invitationUrl: URL, workspaceUrl: URL, lang: 'en' }).html,
    'import-welcome': importWelcomeEmail({ to: 'a@b.example', firstName: 'Jane', workspaceName: WS, resetUrl: URL, workspaceUrl: URL, lang: 'en' }).html,
  };
}

function platformEmails(): Record<string, string> {
  const lang = 'en';
  const lifecycle = new WorkspaceLifecycleTemplate();
  const domain = new CustomDomainCheckTemplate();
  return {
    verification: new EmailVerificationTemplate().html({ firstName: 'Jane', verificationUrl: URL, lang }),
    'password-reset': new PasswordResetTemplate().html({ firstName: 'Jane', resetUrl: URL, lang }),
    notice: new NoticeTemplate().html({ headline: 'A new version is available', action: 'See what is new', url: URL, mandatory: false, lang }),
    'workspace-deleted': lifecycle.html({ kind: 'deleted', workspaceName: WS, purgeDate: 'December 27, 2026', canRestore: true, restoreUrl: URL, lang }),
    'workspace-restored': lifecycle.html({ kind: 'restored', workspaceName: WS, purgeDate: null, canRestore: true, restoreUrl: URL, lang }),
    'custom-domain-failing': domain.html({ kind: 'failing', workspaceName: WS, domain: 'help.acme.example', failingSince: 'November 25, 2026', settingsUrl: URL, lang }),
  };
}

describe('The frame of the emails', () => {
  const marker = t('email.replyMarker', 'en');

  it('opens an email that can be answered with the reply line, before anything else', () => {
    for (const [name, html] of Object.entries(ticketEmails(true))) {
      expect([name, lines(html)[0]]).toEqual([name, marker]);
      expect(html.split('##-').length - 1).toBe(1);
    }
  });

  it('leaves the reply line out of an email whose reply would not reach the ticket', () => {
    for (const html of [...Object.values(ticketEmails(false)), ...Object.values(teamEmails()), ...Object.values(platformEmails())]) {
      expect(html).not.toContain('##-');
    }
  });

  it('shows the ticket reference as the first row of the data panel, above the title', () => {
    for (const [name, html] of Object.entries({ ...ticketEmails(true), ...teamEmails() })) {
      const text = lines(html);
      const row = text.findIndex((l) => l.startsWith('Reference') && l.includes(REF));
      expect([name, row >= 0]).toEqual([name, true]);
      expect([name, text[row + 1].startsWith('Title')]).toEqual([name, true]);
    }
  });

  it('puts the workspace at the head of its emails', () => {
    for (const [name, html] of Object.entries(workspaceEmails())) {
      const text = lines(html).filter((l) => l !== marker);
      expect([name, text[0]]).toEqual([name, WS]);
    }
  });

  it('puts the installation at the head of the platform emails', () => {
    for (const [name, html] of Object.entries(platformEmails())) {
      expect([name, lines(html)[0]]).toEqual([name, APP]);
    }
  });

  it('never writes text in colours that fail contrast', () => {
    for (const html of [...Object.values(workspaceEmails()), ...Object.values(ticketEmails(false)), ...Object.values(platformEmails())]) {
      expect(html).not.toMatch(/#9ca3af/i);
      expect(html).not.toMatch(/#059669/i);
    }
  });

  it('declares the language of the email', () => {
    expect(new PasswordResetTemplate().html({ firstName: 'Ana', resetUrl: URL, lang: 'es' })).toContain('<html lang="es">');
  });

  it('escapes the workspace name wherever it is shown', () => {
    const evil = '<b>Acme & Co</b>';
    const html = new TicketCreatedTemplate().html({ ticketName: TITLE, ticketNumber: REF, ticketUrl: URL, reporterName: 'Jane', priority: 'low', category: '', workspaceName: evil, lang: 'en' });
    expect(html).toContain('&lt;b&gt;Acme &amp; Co&lt;/b&gt;');
    expect(html).not.toContain('<b>Acme');
    expect(lines(html)[0]).toBe(evil);
  });

  it('says why the reader gets a ticket email, with its reference, in the footer', () => {
    const team = lines(teamEmails()['ticket-assigned']);
    expect(team).toContain(REF);
    expect(team[team.length - 1]).toBe(t('email.why.team', 'en', { workspaceName: WS }));
    const customer = lines(ticketEmails(true)['status-changed']);
    expect(customer[customer.length - 1]).toBe(t('email.why.participant', 'en'));
  });

  it('keeps the notice preference line in the footer of a notice', () => {
    const text = lines(platformEmails().notice);
    expect(text[text.length - 1]).toBe(t('notice.manage', 'en'));
  });

  it('starts a comment email with the message, and lists attachments without a download link', () => {
    const html = new NewCommentTemplate().html({
      ticketName: TITLE, ticketNumber: REF, ticketUrl: URL, authorName: 'Carlos Ruiz', commentContent: '<p>I restarted the print server.</p>',
      files: [{ name: 'print-queue.png', size: 184320 }], canReply: false, workspaceName: WS, lang: 'en',
    });
    expect(lines(html).slice(0, 3)).toEqual([WS, 'Carlos Ruiz', 'I restarted the print server.']);
    expect(html).toContain('print-queue.png <span');
    expect(html).toContain('(180 KB)');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('font-style: italic');
  });
});
