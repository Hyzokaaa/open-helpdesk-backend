import { StatusChangedTemplate } from '../../../src/email/templates/status-changed.template';

describe('The status-changed email names the statuses', () => {
  const template = new StatusChangedTemplate();
  const data = { ticketName: 'Printer on fire', ticketUrl: 'https://help.acme.test/t/1', workspaceName: 'Acme' };

  it('words a status nobody named as its behaviour, in the reader\'s language', () => {
    const html = template.html({ ...data, oldStatus: 'open', newStatus: 'pending', lang: 'es' });
    expect(html).toContain('>Abierto</span>');
    expect(html).toContain('>Asignado</span>');
  });

  it('reads a built-in status in the reader\'s language, whatever language it was named in', () => {
    const opened = { name: 'Abierto', translations: { en: 'Open', es: 'Abierto' } };
    expect(template.html({ ...data, oldStatus: 'open', newStatus: 'open', oldStatusName: opened, newStatusName: opened, lang: 'en-GB' })).toContain('>Open</span>');
    expect(template.html({ ...data, oldStatus: 'open', newStatus: 'open', oldStatusName: opened, newStatusName: opened, lang: 'es' })).toContain('>Abierto</span>');
  });

  it('uses the name somebody gave it, the same in every language', () => {
    const html = template.html({ ...data, oldStatus: 'in-progress', newStatus: 'resolved', oldStatusName: null, newStatusName: { name: 'Deployed', translations: {} }, lang: 'es' });
    expect(html).toContain('>En progreso</span>');
    expect(html).toContain('>Deployed</span>');
  });
});
