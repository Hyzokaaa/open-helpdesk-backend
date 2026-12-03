import { matrixFetchFailure } from '../../../src/matrix/infrastructure/http/matrix-fetch-failure';

/** The shapes Node's fetch rejects with: "fetch failed", the reason in `cause`. */
const fetchFailed = (cause: { code?: string; message: string }) =>
  Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error(cause.message), cause.code ? { code: cause.code } : {}) });

describe('Why a Matrix server did not answer', () => {
  const url = 'https://example.org/_matrix/client/v3/login';

  it('names the usual causes instead of "fetch failed"', () => {
    expect(matrixFetchFailure(url, fetchFailed({ message: 'unexpected redirect' }))).toBe("example.org redirects to another address, so it is not the Matrix server itself: type the server's address");
    expect(matrixFetchFailure(url, new Error('the server answered with a redirect'))).toContain('redirects to another address');
    expect(matrixFetchFailure(url, fetchFailed({ code: 'ENOTFOUND', message: 'getaddrinfo ENOTFOUND example.org' }))).toBe('the name example.org was not found (DNS)');
    expect(matrixFetchFailure(url, fetchFailed({ code: 'ECONNREFUSED', message: 'connect ECONNREFUSED' }))).toBe('example.org refused the connection');
    expect(matrixFetchFailure(url, Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' }))).toBe('example.org did not answer in time');
    expect(matrixFetchFailure(url, fetchFailed({ code: 'DEPTH_ZERO_SELF_SIGNED_CERT', message: 'self-signed certificate' }))).toBe('the certificate of example.org is not valid (DEPTH_ZERO_SELF_SIGNED_CERT)');
  });

  it('keeps the technical reason for anything else', () => {
    expect(matrixFetchFailure(url, fetchFailed({ message: 'bad port' }))).toBe('example.org did not answer: bad port');
  });
});
