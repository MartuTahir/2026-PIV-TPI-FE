import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { TotpApi } from './totp.api';

describe('TotpApi', () => {
  let api: TotpApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(TotpApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the status', () => {
    api.status().subscribe();

    const req = http.expectOne('/api/users/me/totp');
    expect(req.request.method).toBe('GET');
    req.flush({ enabled: false, pending: false, recoveryCodesRemaining: 0 });
  });

  it('starts the setup with the password', () => {
    api.setup('secret').subscribe();

    const req = http.expectOne('/api/users/me/totp/setup');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ password: 'secret' });
    req.flush({ secret: 'KEY', otpauthUri: 'otpauth://totp/x' });
  });

  it('confirms with the first code', () => {
    api.confirm('123456').subscribe();

    const req = http.expectOne('/api/users/me/totp/confirm');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ code: '123456' });
    req.flush({ recoveryCodes: [] });
  });

  it('turns it off with a DELETE that carries the password and the code', () => {
    api.disable('secret', '123456').subscribe();

    const req = http.expectOne('/api/users/me/totp');
    expect(req.request.method).toBe('DELETE');
    expect(req.request.body).toEqual({ password: 'secret', code: '123456' });
    req.flush(null);
  });

  it('asks for new recovery codes with a code from the app', () => {
    api.regenerateRecoveryCodes('123456').subscribe();

    const req = http.expectOne('/api/users/me/totp/recovery-codes');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ code: '123456' });
    req.flush({ recoveryCodes: [] });
  });
});
