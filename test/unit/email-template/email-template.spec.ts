import { TicketCustomerNotice as Kind } from '../../../src/ticket/domain/enums/ticket-customer-notice.enum';
import { EmailTemplate } from '../../../src/email-template/domain/entities/email-template';
import { WorkspaceEmailSettings } from '../../../src/email-template/domain/entities/workspace-email-settings';
import { EmailTemplateRepository, WorkspaceEmailSettingsRepository } from '../../../src/email-template/domain/repositories/email-template.repository';
import { EmailTemplateKind } from '../../../src/email-template/domain/email-template-kind';
import { ResolveEmailTemplate } from '../../../src/email-template/domain/services/email-template-resolve';
import { SaveEmailTemplate } from '../../../src/email-template/domain/services/email-template-save';
import { ResetEmailTemplate } from '../../../src/email-template/domain/services/email-template-reset';
import { cleanTexts, fillVariables, problemsIn, renderFormatted } from '../../../src/email-template/domain/email-template-text';
import { footerLines } from '../../../src/email-template/domain/email-template-render';
import { renderSample } from '../../../src/email-template/application/queries/preview-email-template.query';
import { sampleValues } from '../../../src/email-template/domain/email-template-variables';
import { DomainValidationError } from '../../../src/shared/domain/errors';
import { FakeIdGenerator } from '../../mocks/fake-id-generator';

class MemoryTemplates implements EmailTemplateRepository {
  rows: EmailTemplate[] = [];
  async findByWorkspace(workspaceId: string) { return this.rows.filter((r) => r.workspaceId === workspaceId); }
  async findFor(workspaceId: string, mailboxId: string | null, kind: EmailTemplateKind) {
    return this.rows.filter((r) => r.workspaceId === workspaceId && r.mailboxId === mailboxId && r.kind === kind);
  }
  async save(template: EmailTemplate) { this.rows = [...this.rows.filter((r) => r.getId() !== template.getId()), template]; }
  async delete(ids: string[]) { this.rows = this.rows.filter((r) => !ids.includes(r.getId())); }
}

class MemorySettings implements WorkspaceEmailSettingsRepository {
  constructor(private value: WorkspaceEmailSettings | null = null) {}
  async find() { return this.value; }
  async save(settings: WorkspaceEmailSettings) { this.value = settings; }
}

const template = (props: Partial<ConstructorParameters<typeof EmailTemplate>[0]> & { id: string; lang: string }) =>
  new EmailTemplate({ workspaceId: 'ws', mailboxId: null, kind: Kind.RECEIVED, subject: `Subject ${props.lang}`, ...props });

describe('Which template an email uses', () => {
  it('prefers the reader language, then the workspace one, then whatever was written: never the app text over a written one', async () => {
    const templates = new MemoryTemplates();
    templates.rows = [template({ id: 'en', lang: 'en' })];
    const resolve = new ResolveEmailTemplate(templates, new MemorySettings());
    expect((await resolve.execute({ workspaceId: 'ws', mailboxId: null, kind: Kind.RECEIVED, lang: 'es' }))?.template.lang).toBe('en');
    templates.rows.push(template({ id: 'es', lang: 'es' }));
    expect((await resolve.execute({ workspaceId: 'ws', mailboxId: null, kind: Kind.RECEIVED, lang: 'es-ES' }))?.template.lang).toBe('es');
    expect(await resolve.execute({ workspaceId: 'ws', mailboxId: null, kind: Kind.REPLY, lang: 'es' })).toBeNull();
  });

  it('takes the address own text, even in another language, only while the address has it on', async () => {
    const templates = new MemoryTemplates();
    templates.rows = [template({ id: 'ws-es', lang: 'es' }), template({ id: 'abuse-en', lang: 'en', mailboxId: 'abuse' })];
    const settings = new MemorySettings(new WorkspaceEmailSettings({ workspaceId: 'ws', mailboxesWithOwnTemplates: ['abuse'] }));
    const resolve = new ResolveEmailTemplate(templates, settings);
    expect(await resolve.execute({ workspaceId: 'ws', mailboxId: 'abuse', kind: Kind.RECEIVED, lang: 'es' })).toMatchObject({ source: 'mailbox', template: { lang: 'en' } });

    await settings.save(new WorkspaceEmailSettings({ workspaceId: 'ws', mailboxesWithOwnTemplates: [] }));
    expect(await resolve.execute({ workspaceId: 'ws', mailboxId: 'abuse', kind: Kind.RECEIVED, lang: 'es' })).toMatchObject({ source: 'workspace', template: { lang: 'es' } });
  });
});

describe('Filling the variables in', () => {
  it('escapes values in a formatted text and mends the spacing around an empty one', () => {
    expect(renderFormatted('<p>Hi {{customer_name}},</p>', { customer_name: '<b>Ana</b>' })).toBe('<p>Hi &lt;b&gt;Ana&lt;/b&gt;,</p>');
    expect(fillVariables('Hi {{customer_name}},', { customer_name: '' }, 'plain')).toBe('Hi,');
    expect(fillVariables('Hola, {{customer_name}}:', { customer_name: null }, 'plain')).toBe('Hola:');
    expect(fillVariables('Ticket {{ticket_reference}} is open', {}, 'plain')).toBe('Ticket is open');
  });
});

describe('What a template may hold', () => {
  it('refuses unknown variables, ones that mean nothing in the email, links that are not allowed and texts too long', () => {
    const problems = problemsIn(Kind.RECEIVED, {
      subject: 'About {{priority}} {{ticket_colour}}',
      body: '<p>{{agent_name}} <a href="javascript:alert(1)">x</a> <a href="{{ticket_link}}">y</a> <a href="mailto:a@b.c">z</a></p>',
      headline: 'x'.repeat(151),
    });
    expect(problems).toEqual(expect.arrayContaining([
      { field: 'subject', code: 'unknown-variable', detail: 'ticket_colour' },
      { field: 'body', code: 'unavailable-variable', detail: 'agent_name' },
      { field: 'headline', code: 'too-long', detail: '150' },
    ]));
    // The sanitizer drops the javascript: link before it is checked
    expect(problems.some((p) => p.detail === '{{ticket_link}}' || p.detail.startsWith('mailto'))).toBe(false);
  });

  it('keeps only the email own fields and the allowed tags', () => {
    expect(cleanTexts(Kind.REPLY, { subject: 'x', before: '<p style="color:red">Hi</p><script>x</script>', after: '<p></p>' }))
      .toEqual({ before: '<p>Hi</p>x', after: null });
  });
});

describe('Saving and resetting', () => {
  it('saves every language at once, removes an emptied one and reports what each was', async () => {
    const templates = new MemoryTemplates();
    const save = new SaveEmailTemplate(new FakeIdGenerator('tpl'), templates);
    await save.execute({ workspaceId: 'ws', mailboxId: null, kind: Kind.RECEIVED, actorId: 'u', languages: { en: { subject: 'Got it', headline: '', body: '<p>Thanks</p>' }, es: { subject: 'Recibido' } } });
    expect(templates.rows.map((r) => r.lang).sort()).toEqual(['en', 'es']);

    const changes = await save.execute({ workspaceId: 'ws', mailboxId: null, kind: Kind.RECEIVED, actorId: 'u', languages: { es: { subject: '', headline: '', body: '' } } });
    expect(changes).toEqual([{ lang: 'es', before: { subject: 'Recibido', headline: null, body: null }, after: null }]);
    await expect(save.execute({ workspaceId: 'ws', mailboxId: null, kind: Kind.RECEIVED, actorId: 'u', languages: { en: { subject: '{{nope}}' } } })).rejects.toThrow(DomainValidationError);

    expect(await new ResetEmailTemplate(templates).execute({ workspaceId: 'ws', mailboxId: null, kind: Kind.RECEIVED })).toHaveLength(1);
    expect(templates.rows).toHaveLength(0);
  });
});

describe('The email a customer gets', () => {
  it('carries the workspace wording inside the fixed frame, the reference in the subject and its footer', () => {
    const values = { ...sampleValues('en'), workspace_name: 'Acme' };
    const footer = footerLines(new WorkspaceEmailSettings({ workspaceId: 'ws', phone: '+44 20 1234', website: 'https://acme.example', hours: { en: 'Mon-Fri 9-18' } }), 'en');
    const { subject, html } = renderSample(Kind.RECEIVED, 'en', values, { subject: 'We have it, Jane', headlineHtml: 'On it', bodyHtml: '<p>Hello</p><ul><li>One</li></ul>' }, footer);
    expect(subject).toBe('We have it, Jane — TK-000042');
    expect(html).toContain('On it');
    expect(html).toContain('<li style="margin: 0 0 4px;">One</li>');
    expect(html).toContain('Mon-Fri 9-18');
    expect(html).toContain('+44 20 1234');

    const reply = renderSample(Kind.REPLY, 'en', values, { beforeHtml: '<p>Hi Jane,</p>', afterHtml: '<p>Regards</p>' }, []);
    expect(reply.subject).toContain('Re:');
    expect(reply.html.indexOf('Hi Jane,')).toBeLessThan(reply.html.indexOf('Regards'));
  });
});
