import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';

import { toAccountingLoadError } from './accounting-error';

const httpError = (
  status: number,
  body: unknown = null,
  headers?: HttpHeaders,
): HttpErrorResponse => new HttpErrorResponse({ status, error: body, headers });

describe('toAccountingLoadError', () => {
  it('reads a 404 with ACCOUNT_NOT_FOUND as a missing account, keeping the request id', () => {
    expect(
      toAccountingLoadError(httpError(404, { error: 'ACCOUNT_NOT_FOUND', requestId: 'req-1' })),
    ).toEqual({ kind: 'no-account', status: 404, code: 'ACCOUNT_NOT_FOUND', requestId: 'req-1' });
  });

  it('reads a bare 404 as an unavailable route, not as a missing account', () => {
    expect(toAccountingLoadError(httpError(404)).kind).toBe('unavailable');
    expect(toAccountingLoadError(httpError(404, { error: 'RESOURCE_NOT_FOUND' })).kind).toBe(
      'unavailable',
    );
  });

  it('reads a 403 as forbidden', () => {
    expect(toAccountingLoadError(httpError(403, { error: 'ACCESS_FORBIDDEN' }))).toEqual({
      kind: 'forbidden',
      status: 403,
      code: 'ACCESS_FORBIDDEN',
    });
  });

  it('reads 503, gateway errors and a missing answer as unavailable', () => {
    for (const status of [503, 502, 504, 0]) {
      expect(toAccountingLoadError(httpError(status)).kind).toBe('unavailable');
    }
  });

  it('reads any other status as unknown', () => {
    expect(toAccountingLoadError(httpError(500, { error: 'INTERNAL_ERROR' })).kind).toBe('unknown');
  });

  it('takes the request id from the header when the body has none', () => {
    const headers = new HttpHeaders({ 'X-Request-Id': 'req-header' });

    expect(toAccountingLoadError(httpError(503, null, headers)).requestId).toBe('req-header');
  });

  it('never carries the backend message', () => {
    const result = toAccountingLoadError(
      httpError(500, { error: 'INTERNAL_ERROR', message: 'stack trace here' }),
    );

    expect(JSON.stringify(result)).not.toContain('stack trace');
  });

  it('reads a non HTTP error as unknown', () => {
    expect(toAccountingLoadError(new Error('boom'))).toEqual({ kind: 'unknown' });
  });
});
