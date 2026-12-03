import { subjectTicketReferences } from '../../../src/email-inbound/domain/subject-ticket-references';

describe('subjectTicketReferences', () => {
  it('reads a plain reference and one with the organization, in upper case', () => {
    expect(subjectTicketReferences('Re: tk-000042 - printer')).toEqual(['TK-000042']);
    expect(subjectTicketReferences('[TK-ACME-000042] Printer')).toEqual(['TK-ACME-000042', 'TK-ACME', 'ACME-000042']);
  });

  it('tries every window of a hyphenated run, so glued words do not hide the reference', () => {
    expect(subjectTicketReferences('Fwd-TK-000042')).toContain('TK-000042');
    expect(subjectTicketReferences('Wi-Fi-TK-000042 down')).toEqual(['FI-TK-000042', 'TK-000042']);
    expect(subjectTicketReferences('TK-000042-Printer')).toEqual(['TK-000042-PRINTER', 'TK-000042', '000042-PRINTER']);
  });

  it('leaves out what cannot be a reference', () => {
    expect(subjectTicketReferences('Hola, sin referencia')).toEqual([]);
    expect(subjectTicketReferences('Wi-Fi down')).toEqual([]);
    expect(subjectTicketReferences('TOOLONGPREFIX-000042')).toEqual([]);
  });

  it('caps how many it tries for a subject full of hyphenated ids', () => {
    const ids = Array.from({ length: 30 }, (_, i) => `AB-${String(i).padStart(4, '0')}`).join(' ');
    expect(subjectTicketReferences(ids)).toHaveLength(20);
  });
});
