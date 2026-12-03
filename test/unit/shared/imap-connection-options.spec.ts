import { imapConnectionOptions } from '../../../src/shared/infrastructure/imap-connection-options';

const base = { host: 'mail.itss.example', user: 'abuse@itss.example', pass: 'secret' };

describe('imapConnectionOptions: one way to reach a mailbox over IMAP', () => {
  it('TLS by default, on 993 when no port is given', () => {
    expect(imapConnectionOptions(base)).toEqual({
      host: 'mail.itss.example', port: 993, secure: true, auth: { user: 'abuse@itss.example', pass: 'secret' }, logger: false,
    });
  });

  it('TLS without checking the certificate', () => {
    expect(imapConnectionOptions({ ...base, port: 993, encryption: 'tls-insecure' })).toMatchObject({ secure: true, tls: { rejectUnauthorized: false } });
  });

  it('STARTTLS and none connect in plain first, on 143 when no port is given', () => {
    expect(imapConnectionOptions({ ...base, encryption: 'starttls' })).toEqual({
      host: 'mail.itss.example', port: 143, secure: false, auth: { user: 'abuse@itss.example', pass: 'secret' }, logger: false,
    });
    expect(imapConnectionOptions({ ...base, encryption: 'none', port: 1143 })).toMatchObject({ port: 1143, secure: false });
  });

  it('without an encryption, the old TLS switch decides', () => {
    expect(imapConnectionOptions({ ...base, tls: false }).secure).toBe(false);
    expect(imapConnectionOptions({ ...base, tls: true }).secure).toBe(true);
    expect(imapConnectionOptions({ ...base, tls: null }).secure).toBe(true);
    expect(imapConnectionOptions({ ...base, encryption: 'tls', tls: false }).secure).toBe(true);
  });
});
