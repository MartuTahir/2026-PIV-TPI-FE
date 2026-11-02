import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { I18nPort } from '../i18n';
import { FakeI18nPort } from '../i18n/i18n-testing';
import { acceptLanguageInterceptor } from './accept-language.interceptor';

describe('acceptLanguageInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  let fakeI18n: FakeI18nPort;

  beforeEach(() => {
    fakeI18n = new FakeI18nPort();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([acceptLanguageInterceptor])),
        provideHttpClientTesting(),
        { provide: I18nPort, useValue: fakeI18n },
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('attaches Accept-Language header matching the active language for tutor routes', () => {
    http.post('/api/practical-challenge/attempts/123/tutor/messages', {}).subscribe();

    const req = controller.expectOne('/api/practical-challenge/attempts/123/tutor/messages');
    expect(req.request.headers.get('Accept-Language')).toBe('es');
    req.flush({});
  });

  it('updates the Accept-Language header dynamically when the user changes language without reloading', async () => {
    await fakeI18n.setLang('en');

    http.post('/api/practical-challenge/attempts/123/tutor/messages', {}).subscribe();

    const req = controller.expectOne('/api/practical-challenge/attempts/123/tutor/messages');
    expect(req.request.headers.get('Accept-Language')).toBe('en');
    req.flush({});
  });

  it('attaches Accept-Language header matching the active language for notification routes', () => {
    http.get('/api/notifications').subscribe();

    const req = controller.expectOne('/api/notifications');
    expect(req.request.headers.get('Accept-Language')).toBe('es');
    req.flush({});
  });

  it('does not modify or attach Accept-Language header for non-tutor routes', () => {
    http.get('/api/practical-challenge/attempts/123/run').subscribe();

    const req = controller.expectOne('/api/practical-challenge/attempts/123/run');
    expect(req.request.headers.has('Accept-Language')).toBe(false);
    req.flush({});
  });

  it('leaves general endpoints untouched', () => {
    http.get('/api/users/me').subscribe();

    const req = controller.expectOne('/api/users/me');
    expect(req.request.headers.has('Accept-Language')).toBe(false);
    req.flush({});
  });

  it('keeps the headers already present on tutor requests and covers the session endpoint', () => {
    http
      .get('/api/practical-challenge/attempts/123/tutor/session', {
        headers: { 'X-Trace-Id': 'abc' },
      })
      .subscribe();

    const req = controller.expectOne('/api/practical-challenge/attempts/123/tutor/session');
    expect(req.request.headers.get('Accept-Language')).toBe('es');
    expect(req.request.headers.get('X-Trace-Id')).toBe('abc');
    req.flush({});
  });
});
