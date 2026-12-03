import { csatConfirmPage, csatNotFoundPage, csatThanksPage } from '../../../src/csat/infrastructure/nest/csat-pages';
import { CsatRating } from '../../../src/csat/domain/enums/csat-rating.enum';

const context = { lang: 'es', workspaceName: '<b>Acme & Co</b>', ticketName: 'La impresora <script>' };

describe('CSAT survey pages', () => {
  it('opening a survey link only shows the choice, sent by a button to the same address', () => {
    const html = csatConfirmPage(context, CsatRating.BAD);
    expect(html).toContain('<form method="post">');
    expect(html).toContain('Enviar valoración');
    expect(html).toMatch(/value="bad" checked/);
    expect(html).not.toMatch(/value="good" checked/);
  });

  it('speaks the language of the survey email', () => {
    expect(csatConfirmPage({ ...context, lang: 'en' }, CsatRating.GOOD)).toContain('Send rating');
    expect(csatConfirmPage({ ...context, lang: 'en' }, CsatRating.GOOD)).toContain('lang="en"');
    expect(csatThanksPage(context, false)).toContain('Gracias por tu opinión');
    expect(csatThanksPage(context, true)).toContain('Ya tenemos tu valoración');
  });

  it('escapes the workspace and ticket names', () => {
    const html = csatConfirmPage(context, CsatRating.GOOD) + csatThanksPage(context, false);
    expect(html).not.toContain('<b>Acme');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;b&gt;Acme &amp; Co&lt;/b&gt;');
  });

  it('keeps search engines away and says when the survey is gone', () => {
    expect(csatNotFoundPage('es')).toContain('Esta encuesta ya no está disponible');
    expect(csatNotFoundPage('es')).toContain('noindex');
  });
});
